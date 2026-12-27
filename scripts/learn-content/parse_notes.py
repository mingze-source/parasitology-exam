"""Parse the 完整筆記 PDFs (冊一–冊四) into a structured JSON tree.

Output per volume: {volume, title, chapters:[{title, sections:[{num,title,blocks:[...]}]}]}
Block types:
  h3        {text runs}
  p         {runs}
  li        {runs}            (bullet)
  table     {rows:[[runs...]], header: bool}
  callout   {title runs, blocks:[p|li]}
  figure    {id, file, caption, source, page, w, h, tiles?}
  question  national-exam question with options/explanations
Runs: [{t, b?, k? ('key'|'warn'|'note'), i?}]
"""
import json, re, sys, os, hashlib
import pymupdf as fitz
from PIL import Image
import io

HEADER_Y, FOOTER_Y = 45, 790
TEAL, NAVY, RED, GREEN, AMBER, CAPTION = 0x1b7a8c, 0x1f3a5f, 0xb3261e, 0x1e7b34, 0x8a6100, 0x55627a
BULLET_FONTS = ('OpenSymbol',)


def run_kind(span):
    c = span['color']
    if c == TEAL: return 'key'
    if c == RED: return 'warn'
    if c == AMBER: return 'note'
    if c == GREEN: return 'ok'
    return None


def is_bold(span):
    return bool(span['flags'] & 16) or 'Bold' in span['font']


def is_italic(span):
    return bool(span['flags'] & 2) or 'Italic' in span['font']


def merge_runs(runs):
    out = []
    for r in runs:
        if not r['t']:
            continue
        if out and all(out[-1].get(k) == r.get(k) for k in ('b', 'k', 'i')):
            out[-1]['t'] += r['t']
        else:
            out.append(dict(r))
    # trim
    if out:
        out[0]['t'] = out[0]['t'].lstrip()
        out[-1]['t'] = out[-1]['t'].rstrip()
    return [r for r in out if r['t']]


def spans_to_runs(spans):
    runs = []
    for s in spans:
        t = s['text']
        if s['font'].startswith(BULLET_FONTS):
            continue
        r = {'t': t}
        if is_bold(s): r['b'] = 1
        if is_italic(s): r['i'] = 1
        k = run_kind(s)
        if k: r['k'] = k
        runs.append(r)
    return runs


def join_text(prev, nxt):
    """Join two wrapped lines: space only between Latin characters."""
    if not prev: return nxt
    a, b = prev[-1:], nxt[:1]
    if re.match(r'[A-Za-z0-9.,;:)\]%µ&]', a) and re.match(r'[A-Za-z0-9(\[]', b):
        return prev + ' ' + nxt
    return prev + nxt


def runs_text(runs):
    return ''.join(r['t'] for r in runs)


def append_runs(dst, src):
    """Append wrapped line runs, inserting a space between Latin words."""
    if not dst:
        dst.extend(src); return
    if not src: return
    a = dst[-1]['t'][-1:] if dst[-1]['t'] else ''
    b = src[0]['t'][:1]
    if re.match(r'[A-Za-z0-9.,;:)\]%µ&]', a) and re.match(r'[A-Za-z0-9(\[]', b):
        src = [dict(src[0], t=' ' + src[0]['t'])] + src[1:]
    dst.extend(src)


def color_of(fill):
    if not fill: return None
    return tuple(round(x, 3) for x in fill)


def page_items(page):
    """Return reading-order items for a page: lines, images, tables, boxes."""
    d = page.get_text('dict')
    tables = []
    try:
        for t in page.find_tables().tables:
            tables.append(t)
    except Exception:
        pass
    # 辨識卡 areas (light box on the right, drawing on the left). A card drawn with
    # border lines right under a table gets merged into it; cut tables off there.
    img_blocks = [fitz.Rect(b['bbox']) for b in d['blocks'] if b['type'] == 1 and b['bbox'][3] - b['bbox'][1] > 20]
    card_tops = []
    for dr in page.get_drawings():
        f = dr.get('fill'); r = dr['rect']
        if not f or sum(f) / 3 < 0.8 or r.x0 < 230 or r.width < 200 or r.height < 40:
            continue
        left = [ib for ib in img_blocks if ib.x1 <= r.x0 + 4 and ib.y1 > r.y0 and ib.y0 < r.y1]
        if left:
            card_tops.append(min(r.y0, min(ib.y0 for ib in left)))
    if card_tops:
        from types import SimpleNamespace as NS
        cut = []
        for t in tables:
            tb = fitz.Rect(t.bbox)
            tops = [ct for ct in card_tops if tb.y0 < ct - 2 < tb.y1]
            if not tops:
                cut.append(t); continue
            top = min(tops)
            rows = [rw for rw in t.rows if rw.bbox[3] <= top + 1]
            if rows:
                cut.append(NS(bbox=(tb.x0, tb.y0, tb.x1, max(rw.bbox[3] for rw in rows)), rows=rows))
        tables = cut
    # A 辨識卡 drawn with borders but no fill looks like a table holding a picture.
    extra_card_boxes = []
    keep = []
    for t in tables:
        tb = fitz.Rect(t.bbox)
        pics = [ib for ib in img_blocks if tb.contains(fitz.Point((ib.x0 + ib.x1) / 2, (ib.y0 + ib.y1) / 2)) and ib.x1 < tb.x0 + tb.width * 0.6]
        if pics:
            ib = pics[0]
            extra_card_boxes.append({'rect': fitz.Rect(ib.x1 + 2, tb.y0, tb.x1, tb.y1), 'fill': None})
        else:
            keep.append(t)
    tables = keep
    tboxes = [fitz.Rect(t.bbox) for t in tables]
    tables += missed_tables(page, tboxes)
    tboxes = [fitz.Rect(t.bbox) for t in tables]

    # light filled boxes = callouts (exclude table cell fills)
    boxes = []
    for dr in page.get_drawings():
        f = dr.get('fill')
        r = dr['rect']
        if not f or r.width < 200 or r.height < 25: continue
        if any(tb.intersects(r) and tb.contains(fitz.Point(r.x0 + 2, r.y0 + 2)) for tb in tboxes): continue
        lum = sum(f) / 3
        if lum < 0.8: continue  # dark fills are table headers
        if any(abs(b['rect'].x0 - r.x0) < 1 and abs(b['rect'].y0 - r.y0) < 1 for b in boxes): continue
        boxes.append({'rect': r, 'fill': color_of(f)})

    items = []
    for b in d['blocks']:
        if b['type'] == 1:
            continue
        for ln in b['lines']:
            spans = [s for s in ln['spans'] if s['text'].strip() or s['text'] == ' ']
            if not [s for s in spans if s['text'].strip()]: continue
            bb = fitz.Rect(ln['bbox'])
            if bb.y1 < HEADER_Y or bb.y0 > FOOTER_Y: continue
            big = max(s['size'] for s in spans) >= 11.4
            if not big and any(tb.contains(fitz.Point((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2)) for tb in tboxes):
                continue
            items.append({'kind': 'line', 'bbox': bb, 'spans': spans})
    for b in d['blocks']:
        if b['type'] == 1 and b['bbox'][3] - b['bbox'][1] > 20:
            items.append({'kind': 'image', 'bbox': fitz.Rect(b['bbox']), 'xref': b['image']})
    for t in tables:
        items.append({'kind': 'table', 'bbox': fitz.Rect(t.bbox), 'table': t})

    # 辨識卡 (new edition): drawing on the left with an 8pt "自繪辨識圖（…）" caption
    # under it, key points in a light box on the right. Pull the whole card out
    # so the row-merging below doesn't splice the two columns together.
    def centre(bb):
        return fitz.Point((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2)
    used = set()
    for bx in boxes + extra_card_boxes:
        r = bx['rect']
        if r.x0 < 230:
            continue
        imgs = [it for it in items if it['kind'] == 'image' and id(it) not in used and it['bbox'].x1 <= r.x0 + 4 and it['bbox'].y1 > r.y0 and it['bbox'].y0 < r.y1]
        if not imgs:
            continue
        img = imgs[0]
        caps = [it for it in items if it['kind'] == 'line' and it['bbox'].x1 <= r.x0 + 4
                and it['bbox'].y0 >= img['bbox'].y1 - 3 and it['bbox'].y0 <= r.y1 + 30
                and max(sp['size'] for sp in it['spans']) <= 8.6]
        if not caps or not ''.join(sp['text'] for sp in caps[0]['spans']).strip().startswith('自繪辨識圖'):
            continue
        inside = [it for it in items if it['kind'] == 'line' and r.contains(centre(it['bbox']))]
        for it in [img] + caps + inside:
            used.add(id(it))
        caps.sort(key=lambda it: it['bbox'].y0)
        bbox = fitz.Rect(r) | img['bbox']
        for c in caps:
            bbox |= c['bbox']
        items.append({'kind': 'card', 'bbox': bbox, 'xref': img['xref'], 'img_bbox': img['bbox'],
                      'caption': ''.join(''.join(sp['text'] for sp in c['spans']).strip() for c in caps),
                      'lines': inside})
    items = [it for it in items if id(it) not in used]

    # group lines that sit on the same visual row (bullet glyphs / emoji sit a few px lower)
    lines = [it for it in items if it['kind'] == 'line']
    lines.sort(key=lambda it: (it['bbox'].y0 + it['bbox'].y1) / 2)
    merged = []
    for it in lines:
        cy = (it['bbox'].y0 + it['bbox'].y1) / 2
        if merged:
            g = merged[-1]
            gcy = (g['bbox'].y0 + g['bbox'].y1) / 2
            # same row if centres are close and the boxes overlap vertically
            if abs(gcy - cy) < 5 and not (it['bbox'].x0 < g['bbox'].x1 and it['bbox'].x1 > g['bbox'].x0 and abs(gcy - cy) > 3):
                g['parts'].append(it)
                g['bbox'] = g['bbox'] | it['bbox']
                continue
        merged.append({'kind': 'line', 'bbox': fitz.Rect(it['bbox']), 'parts': [it]})
    for g in merged:
        g['parts'].sort(key=lambda p: p['bbox'].x0)
        g['spans'] = [s for p in g['parts'] for s in p['spans']]
        # a row that holds two columns far apart (table-like layouts) stays one line; fine for prose
        del g['parts']
    others = [it for it in items if it['kind'] != 'line']
    allit = merged + others
    allit.sort(key=lambda it: (it['bbox'].y0, it['bbox'].x0))
    for it in allit:
        it['box'] = None
        for bx in boxes:
            if bx['rect'].contains(fitz.Point(it['bbox'].x0 + 1, (it['bbox'].y0 + it['bbox'].y1) / 2)):
                it['box'] = bx
                break
    return allit


def missed_tables(page, tboxes):
    """Tables PyMuPDF misses (e.g. one sitting right under another): a dark header
    row of cells plus grid lines below it. Returns objects shaped like
    PyMuPDF tables (bbox, rows[].cells) for table_block()."""
    from types import SimpleNamespace as NS
    drs = page.get_drawings()
    heads = []
    for dr in drs:
        f = dr.get('fill'); r = dr['rect']
        if not f or sum(f) / 3 > 0.5 or not (10 <= r.height <= 45) or r.width < 30:
            continue
        c = fitz.Point((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)
        if any(tb.contains(c) for tb in tboxes):
            continue
        if any(abs(h.x0 - r.x0) < 1 and abs(h.y0 - r.y0) < 1 for h in heads):
            continue
        heads.append(fitz.Rect(r))
    rows_by_y = {}
    for h in heads:
        rows_by_y.setdefault(round(h.y0), []).append(h)
    out = []
    for y, cells in rows_by_y.items():
        if len(cells) < 2:
            continue
        cells.sort(key=lambda r: r.x0)
        x0, x1, top, hb = cells[0].x0, cells[-1].x1, min(c.y0 for c in cells), max(c.y1 for c in cells)
        # grid: vertical line at the left edge tells how far down the table goes
        bottom = hb
        hs = set()
        for dr in drs:
            r = dr['rect']
            if r.width < 2 and abs(r.x0 - x0) < 2 and r.y0 <= hb + 2:
                bottom = max(bottom, r.y1)
        for dr in drs:
            r = dr['rect']
            if r.height < 2 and r.x0 <= x0 + 3 and r.x1 >= x1 - 3 and hb - 1 <= r.y0 <= bottom + 1:
                hs.add(round(r.y0))
        ys = sorted(set([round(top), round(hb)] + list(hs) + [round(bottom)]))
        ys = [v for i, v in enumerate(ys) if i == 0 or v - ys[i - 1] > 4]
        if len(ys) < 3:
            continue
        cols = [(c.x0, c.x1) for c in cells]
        rows = [NS(cells=[(a, ys[i], b, ys[i + 1]) for a, b in cols]) for i in range(len(ys) - 1)]
        out.append(NS(bbox=(x0, top, x1, ys[-1]), rows=rows))
    return out


def table_block(t, page):
    d = page.get_text('dict')
    spans = []
    for b in d['blocks']:
        if b['type']: continue
        for ln in b['lines']:
            for s in ln['spans']:
                if s['text'].strip(): spans.append(s)
    rows = []
    header = False
    # column edges from the most complete row; used to split a header row whose
    # cells PyMuPDF merged (dark header band without vertical rules)
    full = max(t.rows, key=lambda rw: sum(1 for cb in rw.cells if cb is not None))
    col_edges = [(cb[0], cb[2]) for cb in full.cells if cb is not None]
    for ri, row in enumerate(t.rows):
        cells_in = list(row.cells)
        if ri == 0 and len([cb for cb in cells_in if cb is not None]) <= len(col_edges):
            ys = [cb for cb in cells_in if cb is not None]
            if ys:
                y0, y1 = min(cb[1] for cb in ys), max(cb[3] for cb in ys)
                inside = [sp for sp in spans if y0 <= (sp['bbox'][1] + sp['bbox'][3]) / 2 <= y1]
                def col_of(sp):
                    cx = (sp['bbox'][0] + sp['bbox'][2]) / 2
                    return next((k for k, (a, b) in enumerate(col_edges) if a - 1 <= cx <= b + 1), None)
                used_cols = {col_of(sp) for sp in inside if sp['bbox'][0] >= col_edges[0][0] - 2}
                merged = any(cb is not None and sum(1 for (a, b) in col_edges if a >= cb[0] - 1 and b <= cb[2] + 1) > 1 for cb in cells_in)
                if merged and len(used_cols - {None}) > 1:
                    cells_in = [(a, y0, b, y1) for (a, b) in col_edges]
        cells = []
        for cb in cells_in:
            if cb is None:
                cells.append(None); continue
            r = fitz.Rect(cb)
            inside = [s for s in spans if r.contains(fitz.Point((s['bbox'][0] + s['bbox'][2]) / 2, (s['bbox'][1] + s['bbox'][3]) / 2))]
            inside.sort(key=lambda s: (round(s['bbox'][1] / 3), s['bbox'][0]))
            runs = []
            last_y = None
            for s in inside:
                rr = spans_to_runs([s])
                if last_y is not None and abs(s['bbox'][1] - last_y) > 4:
                    append_runs(runs, rr)
                else:
                    runs.extend(rr)
                last_y = s['bbox'][1]
            if ri == 0 and inside and all(s['color'] == 0xffffff for s in inside):
                header = True
            for x in runs:
                if x.get('k') is None and ri == 0 and header: pass
            cells.append(merge_runs(runs))
        row_spans = [sp for cb in row.cells if cb is not None for sp in spans
                     if fitz.Rect(cb).contains(fitz.Point((sp['bbox'][0] + sp['bbox'][2]) / 2, (sp['bbox'][1] + sp['bbox'][3]) / 2))]
        if row_spans and all(sp['size'] >= 11.4 for sp in row_spans):
            continue  # a section heading caught inside the table grid
        rows.append(cells)
    return {'type': 'table', 'header': header, 'rows': rows}


SOURCE_PATTERNS = [
    (r'CDC\s*DPDx', 'cdc-dpdx'),
    (r'疾管署|疾病管制署|圖譜', 'tw-cdc'),
    (r'實驗投影片|課堂投影片|課堂實驗|正課投影片|投影片', 'class-slides'),
    (r'本筆記繪製|本筆記重繪|重繪', 'notes-drawn'),
]


def parse_source(caption):
    m = re.search(r'（(?:來源|資料來源)[:：]([^）]*(?:）[^）]*)*?)）\s*$', caption)
    src_text = None
    drawn = '本筆記繪製' in caption or '本筆記重繪' in caption or '依課堂與 CDC 重繪' in caption
    m2 = re.search(r'（(本筆記[^）]*?)）\s*$', caption)
    if m2:
        src_text = m2.group(1)
    else:
        m3 = re.search(r'（來源[:：](.*)）\s*$', caption)
        if m3: src_text = m3.group(1)
    keys = []
    hay = src_text or caption
    if drawn: keys.append('notes-drawn')
    for pat, key in SOURCE_PATTERNS:
        if key == 'notes-drawn': continue
        if re.search(pat, hay) and key not in keys:
            keys.append(key)
    return {'text': src_text or '', 'keys': keys, 'drawn': drawn}


def save_image(doc, data, out_dir, fig_id):
    img = Image.open(io.BytesIO(data))
    if img.mode in ('RGBA', 'LA', 'P'):
        img = img.convert('RGBA'); bg = Image.new('RGB', img.size, (255, 255, 255)); bg.paste(img, mask=img.split()[-1]); img = bg
    img = img.convert('RGB')
    w, h = img.size
    maxw = 1600
    if w > maxw:
        img = img.resize((maxw, round(h * maxw / w)), Image.LANCZOS)
    fn = f'{fig_id}.webp'
    img.save(os.path.join(out_dir, fn), 'WEBP', quality=80, method=4)
    return fn, img.size, img


def split_plate(img, cols, rows, out_dir, fig_id, n, start='A'):
    w, h = img.size
    tiles = []
    for r in range(rows):
        for c in range(cols):
            if r * cols + c >= n:
                break
            box = (round(c * w / cols), round(r * h / rows), round((c + 1) * w / cols), round((r + 1) * h / rows))
            tile = img.crop(box)
            # trim white/grey borders
            g = tile.convert('L').point(lambda v: 255 if v < 238 else 0)
            bb = g.getbbox()
            if bb and (bb[2] - bb[0]) > 30 and (bb[3] - bb[1]) > 30:
                tile = tile.crop(bb)
            letter = chr(ord(start) + r * cols + c)
            fn = f'{fig_id}-{letter}.webp'
            tile.save(os.path.join(out_dir, fn), 'WEBP', quality=80, method=4)
            tiles.append({'label': letter, 'file': fn, 'w': tile.size[0], 'h': tile.size[1]})
    return tiles


def parse_volume(path, vol, out_img_dir):
    doc = fitz.open(path)
    os.makedirs(out_img_dir, exist_ok=True)
    chapters = []
    cur_ch = None
    cur_sec = None
    started = False
    pending_para = None  # current paragraph/bullet being built
    cur_callout = None
    pending_fig = None
    fig_seq = 0
    last_line_bottom = None
    last_line_x = None
    cur_q = None

    def target():
        if cur_sec is None:
            return None
        if cur_callout is not None:
            return cur_callout['blocks']
        return cur_sec['blocks']

    def flush_para():
        nonlocal pending_para
        if pending_para is not None:
            pending_para['runs'] = merge_runs(pending_para['runs'])
            if pending_para['runs']:
                tgt = pending_para.pop('_tgt')
                tgt.append(pending_para)
            pending_para = None

    def close_callout():
        nonlocal cur_callout
        flush_para()
        if cur_callout is not None:
            if cur_callout['blocks'] or cur_callout.get('title'):
                cur_sec['blocks'].append(cur_callout)
            cur_callout = None

    LIMIT = int(os.environ.get("LIMIT", "0")) or len(doc)
    for pno in range(LIMIT):
        if pno % 20 == 0: print("page", pno, file=sys.stderr, flush=True)
        page = doc[pno]
        for it in page_items(page):
            if it['kind'] == 'line':
                spans = it['spans']
                txt = ''.join(s['text'] for s in spans).strip()
                s0 = next(s for s in spans if s['text'].strip())
                size = round(s0['size'], 1)
                col = s0['color']
                bb = it['bbox']

                # ---- headings
                if size >= 19 and col == NAVY and re.match(r'第\s*\d+\s*章', txt):
                    close_callout(); flush_para()
                    started = True
                    m = re.match(r'第\s*(\d+)\s*章\s*(.*)', txt)
                    cur_ch = {'num': int(m.group(1)), 'title': m.group(2).strip(), 'sections': []}
                    chapters.append(cur_ch)
                    cur_sec = {'num': f'{cur_ch["num"]}.0', 'title': '本章導讀', 'blocks': [], 'page': pno + 1}
                    cur_ch['sections'].append(cur_sec)
                    last_line_bottom = None
                    continue
                if not started:
                    continue
                if size >= 19 and col == NAVY:
                    if cur_ch:
                        cur_ch['title'] = join_text(cur_ch['title'], txt)
                    continue
                if cur_ch and '國考題' in cur_ch['title']:
                    continue  # national exam chapters are parsed by parse_questions.py
                if size >= 13.5 and col == NAVY:
                    close_callout(); flush_para()
                    m = re.match(r'(\d+\.\d+)\s*(.*)', txt)
                    if m:
                        cur_sec = {'num': m.group(1), 'title': m.group(2).strip(), 'blocks': [], 'page': pno + 1}
                        cur_ch['sections'].append(cur_sec)
                    else:
                        # continuation of a wrapped section title
                        if cur_sec and not cur_sec['blocks']:
                            cur_sec['title'] = join_text(cur_sec['title'], txt)
                        else:
                            cur_sec = {'num': '', 'title': txt, 'blocks': [], 'page': pno + 1}
                            cur_ch['sections'].append(cur_sec)
                    last_line_bottom = None
                    continue
                if size >= 19 and col == NAVY:
                    # wrapped chapter title
                    if cur_ch: cur_ch['title'] = join_text(cur_ch['title'], txt)
                    continue
                if size == 11.5 and col == TEAL and is_bold(s0) and it['box'] is None:
                    close_callout(); flush_para()
                    cur_sec['blocks'].append({'type': 'h3', 'runs': merge_runs(spans_to_runs(spans)), 'page': pno + 1})
                    last_line_bottom = bb.y1
                    continue

                # ---- figure captions
                # 辨識圖 without a key-point box: small grey "自繪辨識圖（…）" under the drawing
                if size <= 8.6 and txt.startswith('自繪辨識圖') and pending_fig is not None and 'caption' not in pending_fig:
                    pending_fig['caption'] = txt
                    pending_fig['_capy'] = bb.y1
                    continue
                if col == CAPTION and size <= 9.5:
                    if re.match(r'圖\s*\d', txt) and pending_fig is not None and 'caption' not in pending_fig:
                        pending_fig['caption'] = txt
                        pending_fig['_capy'] = bb.y1
                        continue
                    if pending_fig is not None and 'caption' in pending_fig and bb.y0 - pending_fig['_capy'] < 8:
                        pending_fig['caption'] = join_text(pending_fig['caption'], txt)
                        pending_fig['_capy'] = bb.y1
                        continue
                    if re.match(r'圖\s*\d', txt):
                        # caption without a detected image (vector drawing)
                        flush_para()
                        tgt = target()
                        if tgt is not None:
                            tgt.append({'type': 'figure', 'caption': txt, 'file': None, 'page': pno + 1, 'vector': True})
                        continue

                # ---- national exam questions
                if size == 10.0 and col == NAVY and re.match(r'Q\d', txt):
                    close_callout(); flush_para()
                    m = re.match(r'(Q[\d.\-]+)\s*(.*?)\s*｜\s*答案[:：]\s*([A-E])\s*｜\s*對照本筆記\s*([\d.]+)', txt)
                    cur_q = {'type': 'question', 'qid': m.group(1) if m else txt.split()[0],
                             'meta': (m.group(2) if m else txt), 'answer': m.group(3) if m else '',
                             'ref': m.group(4).rstrip('.') if m else '', 'stem': [], 'options': [], 'core': '', 'page': pno + 1}
                    cur_sec['blocks'].append(cur_q)
                    last_line_bottom = bb.y1
                    continue
                if cur_q is not None:
                    letter = s0['text'].strip()
                    if size == 9.5 and is_bold(s0) and re.fullmatch(r'[A-E]', letter) and s0['color'] in (0x44546a, GREEN):
                        rest = merge_runs(spans_to_runs(spans[1:]))
                        cur_q['options'].append({'key': letter, 'runs': rest, 'explain': '', 'correct': s0['color'] == GREEN})
                        last_line_bottom = bb.y1
                        continue
                    if size == 9.0 and col in (GREEN, RED) and cur_q['options']:
                        o = cur_q['options'][-1]
                        o['explain'] = join_text(o['explain'], txt)
                        last_line_bottom = bb.y1
                        continue
                    if size == 9.0 and col == AMBER:
                        cur_q['core'] = join_text(cur_q['core'], txt)
                        last_line_bottom = bb.y1
                        continue
                    if not cur_q['options'] and size <= 10.5:
                        # stem lines
                        append_runs(cur_q['stem'], spans_to_runs(spans))
                        last_line_bottom = bb.y1
                        continue
                    if cur_q['options'] and size <= 9.5 and col in (0, 0x44546a):
                        # wrapped option text / explanation continuation
                        o = cur_q['options'][-1]
                        if o['explain']:
                            o['explain'] = join_text(o['explain'], txt)
                        else:
                            append_runs(o['runs'], spans_to_runs(spans))
                        last_line_bottom = bb.y1
                        continue
                    cur_q = None

                # ---- callout boxes
                if it['box'] is not None:
                    if cur_callout is None or cur_callout['_rect'] != tuple(it['box']['rect']):
                        close_callout()
                        fill = it['box']['fill']
                        tone = 'warn' if fill and fill[0] > fill[2] + 0.02 else 'info'
                        cur_callout = {'type': 'callout', 'tone': tone, 'title': None, 'blocks': [], '_rect': tuple(it['box']['rect'])}
                        if is_bold(s0) and col in (TEAL, RED, AMBER, NAVY) and len(txt) < 60:
                            cur_callout['title'] = merge_runs(spans_to_runs(spans))
                            last_line_bottom = bb.y1; last_line_x = bb.x0
                            continue
                else:
                    if cur_callout is not None:
                        close_callout()

                # ---- paragraphs / bullets
                is_bullet = any(s['font'].startswith(BULLET_FONTS) for s in spans[:1]) or \
                    (spans[0]['text'].strip() in ('•', '▪', '‧', '●', '◦'))
                runs = spans_to_runs(spans)
                if runs and runs[0]['t'].strip() in ('•', '▪', '●'):
                    runs = runs[1:]
                tgt = target()
                if tgt is None: continue
                gap = (bb.y0 - last_line_bottom) if last_line_bottom is not None else 999
                # inside a box, "標籤：…" after a finished sentence starts a new paragraph
                labelled = cur_callout is not None and pending_para is not None and \
                    re.match(r'[^，。；：:\s]{1,20}[：:]', txt) is not None and \
                    runs_text(pending_para['runs']).rstrip().endswith(('。', '）', '！'))
                new_block = is_bullet or pending_para is None or gap > 9 or labelled or \
                    (pending_para['type'] == 'p' and bb.x0 > (last_line_x or 0) + 12)
                if new_block:
                    flush_para()
                    pending_para = {'type': 'li' if is_bullet else 'p', 'runs': [], '_tgt': tgt, 'page': pno + 1}
                append_runs(pending_para['runs'], runs)
                last_line_bottom = bb.y1
                last_line_x = bb.x0 if not is_bullet else bb.x0
                continue

            if not started or cur_sec is None:
                continue
            if cur_ch and '國考題' in cur_ch['title']:
                continue
            if it['kind'] == 'card':
                close_callout(); flush_para()
                cur_q = None
                # rows inside the card (the ⭐ glyph sits a few px off the text baseline)
                rows = []
                for ln in sorted(it['lines'], key=lambda x: (x['bbox'].y0 + x['bbox'].y1) / 2):
                    cy = (ln['bbox'].y0 + ln['bbox'].y1) / 2
                    if rows and abs(rows[-1]['cy'] - cy) < 5:
                        rows[-1]['parts'].append(ln)
                    else:
                        rows.append({'cy': cy, 'parts': [ln]})
                title = None
                blocks = []
                for k, row in enumerate(rows):
                    row['parts'].sort(key=lambda x: x['bbox'].x0)
                    spans = [sp for x in row['parts'] for sp in x['spans']]
                    s0 = next(sp for sp in spans if sp['text'].strip())
                    txt = ''.join(sp['text'] for sp in spans).strip()
                    if k == 0 and s0['size'] >= 11 and s0['color'] == TEAL:
                        title = merge_runs(spans_to_runs(spans))
                        continue
                    runs = spans_to_runs(spans)
                    if txt.startswith('・'):
                        first = runs[0]
                        first['t'] = first['t'].lstrip().lstrip('・').lstrip()
                        if not first['t']:
                            runs = runs[1:]
                        blocks.append({'type': 'li', 'runs': runs, 'page': pno + 1})
                    elif s0['color'] in (GREEN, RED) and re.match(r'[^：:]{2,8}[：:]', txt):
                        blocks.append({'type': 'p', 'runs': runs, 'page': pno + 1})
                    elif blocks:
                        append_runs(blocks[-1]['runs'], runs)
                    else:
                        blocks.append({'type': 'p', 'runs': runs, 'page': pno + 1})
                for b in blocks:
                    b['runs'] = merge_runs(b['runs'])
                fig_seq += 1
                fig_id = f'{vol}-p{pno + 1:03d}-{fig_seq:03d}'
                name = runs_text(title).strip() if title else ''
                cap = it['caption']
                if name:
                    cap = name + '　' + cap
                fig = {'type': 'figure', 'id': fig_id, '_xref': it['xref'], 'page': pno + 1,
                       'bbox': [round(v) for v in it['img_bbox']], 'caption': cap}
                cur_sec['blocks'].append(fig)
                cur_sec['blocks'].append({'type': 'callout', 'tone': 'info', 'title': title, 'blocks': blocks, 'card': True})
                pending_fig = None
                last_line_bottom = it['bbox'].y1
                continue
            if it['kind'] == 'image':
                flush_para()
                if cur_callout is not None and it['box'] is None: close_callout()
                fig_seq += 1
                fig_id = f'{vol}-p{pno + 1:03d}-{fig_seq:03d}'
                pending_fig = {'type': 'figure', 'id': fig_id, '_xref': it['xref'], 'page': pno + 1, 'bbox': [round(v) for v in it['bbox']]}
                tgt = target() or cur_sec['blocks']
                tgt.append(pending_fig)
                last_line_bottom = it['bbox'].y1
                continue
            if it['kind'] == 'table':
                close_callout(); flush_para()
                cur_q = None
                tb = table_block(it['table'], page)
                tb['page'] = pno + 1
                cur_sec['blocks'].append(tb)
                last_line_bottom = it['bbox'].y1
                continue
    close_callout(); flush_para()

    # save figures
    figs = []

    def walk(blocks):
        for b in blocks:
            if b.get('type') == 'figure' and '_xref' in b:
                figs.append(b)
            if b.get('type') == 'callout':
                walk(b['blocks'])
    for ch in chapters:
        for s in ch['sections']:
            walk(s['blocks'])
    for f in figs:
        xref = f.pop('_xref')
        fn, (w, h), img = save_image(doc, xref, out_img_dir, f['id'])
        f['file'] = fn; f['w'] = w; f['h'] = h
        cap = f.get('caption', '')
        f.pop('_capy', None)
        f['source'] = parse_source(cap)
        if not cap and w / max(h, 1) > 4:
            # a typeset formula from the notes (e.g. 寄生率 = 被寄生紅血球數 / …), not a picture
            f['formula'] = True
            f['source'] = {'text': '本筆記排版的公式', 'keys': ['notes-drawn'], 'drawn': True}
        m = re.search(r'照片\s*([A-Z])[–-]([A-Z])', cap)
        if m:
            start = m.group(1)
            n = ord(m.group(2)) - ord(start) + 1
            if n <= 2: cols, rows = 2, 1
            elif n == 3: cols, rows = 3, 1
            elif n == 4: cols, rows = 4, 1
            elif n <= 6: cols, rows = 3, 2
            else: cols, rows = 3, 3
            f['tiles'] = split_plate(img, cols, rows, out_img_dir, f['id'], n, start)
    for ch in chapters:
        for s in ch['sections']:
            for b in s['blocks']:
                b.pop('_rect', None)
                if b.get('type') == 'callout':
                    for x in b['blocks']: x.pop('_tgt', None)
    return chapters


if __name__ == '__main__':
    src, vol, out_json, out_img = sys.argv[1:5]
    chapters = parse_volume(src, vol, out_img)
    json.dump({'volume': vol, 'chapters': chapters}, open(out_json, 'w'), ensure_ascii=False, indent=1)
    nfig = sum(1 for ch in chapters for s in ch['sections'] for b in s['blocks'] if b.get('type') == 'figure')
    print(vol, 'chapters', len(chapters), 'sections', sum(len(c['sections']) for c in chapters), 'figures', nfig)
