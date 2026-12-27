"""Extract questions and flashcards.

  national  : 國考題詳解 chapters of 冊一–冊四 (per-option explanations + 核心觀念)
  school    : 校內考古題詳解 (期中考複習筆記 ch10, 期末考複習筆記 ch7)
  predicted : 預測題 + 預測會怎麼變 from 國考預測與速記表 (期中篇/期末篇)
  cards     : 速記聯想表 (看到 → 立刻聯想 → 為什麼) from 國考預測與速記表 ch1
"""
import json, re, sys, subprocess
import pymupdf as fitz

NAVY, GREEN, RED, AMBER, CAPTION = 0x1f3a5f, 0x1e7b34, 0xb3261e, 0x8a6100, 0x55627a


def rows_of(page):
    d = page.get_text('dict')
    spans = []
    for b in d['blocks']:
        if b['type']: continue
        for ln in b['lines']:
            for s in ln['spans']:
                if s['text'].strip() and 45 < s['bbox'][1] < 790:
                    spans.append(s)
    spans.sort(key=lambda s: (s['bbox'][1] + s['bbox'][3]) / 2)
    rows = []
    for s in spans:
        cy = (s['bbox'][1] + s['bbox'][3]) / 2
        if rows and abs(rows[-1]['cy'] - cy) < 4.5:
            rows[-1]['spans'].append(s)
        else:
            rows.append({'cy': cy, 'spans': [s]})
    for r in rows:
        r['spans'].sort(key=lambda s: s['bbox'][0])
    return rows


def bold(s): return bool(s['flags'] & 16) or 'Bold' in s['font']


def runs(spans):
    out = []
    for s in spans:
        t = s['text']
        r = {'t': t}
        if bold(s): r['b'] = 1
        if s['color'] == 0x1b7a8c: r['k'] = 'key'
        if out and out[-1].get('b') == r.get('b') and out[-1].get('k') == r.get('k'):
            out[-1]['t'] += t
        else:
            out.append(r)
    return out


def join(a, b):
    if not a: return b
    if re.match(r'[A-Za-z0-9.,;:)%µ]', a[-1:]) and re.match(r'[A-Za-z0-9(]', b[:1]): return a + ' ' + b
    return a + b


def text(spans): return ''.join(s['text'] for s in spans).strip()


def parse_exam_doc(path, kind, chapter_pred):
    doc = fitz.open(path)
    out = []
    chapter = None
    section = None
    q = None
    in_scope = False
    for pno, page in enumerate(doc):
        for row in rows_of(page):
            sp = row['spans']
            s0 = sp[0]
            t = text(sp)
            size = round(s0['size'], 1)
            if size >= 19 and s0['color'] == NAVY and re.match(r'第\s*\d+\s*章', t):
                chapter = re.sub(r'^第\s*\d+\s*章\s*', '', t)
                in_scope = chapter_pred(chapter)
                q = None
                continue
            if size >= 19 and s0['color'] == NAVY:
                continue
            if size >= 13.5 and s0['color'] == NAVY:
                m = re.match(r'(\d+\.\d+)\s*(.*)', t)
                if m:
                    section = {'num': m.group(1), 'title': m.group(2)}
                    if not in_scope and chapter_pred(section['title']):
                        in_scope = True
                q = None
                continue
            if not in_scope:
                continue
            if size == 10.0 and s0['color'] == NAVY and re.match(r'Q[\d.\-]+', s0['text'].strip()):
                qid = s0['text'].strip()
                rest = text(sp[1:])
                ans = re.search(r'答案[:：]\s*([A-E](?:\s*[、,]\s*[A-E])*)', rest)
                ref = re.search(r'對照本筆記\s*([\d.]+)', rest)
                seen = re.search(r'考過[:：]\s*([^｜]+)', rest)
                meta = re.split(r'｜', rest)[0].strip()
                q = {'id': qid, 'kind': kind, 'source': meta, 'answer': re.sub(r'\s', '', ans.group(1)).split('、') if ans else [],
                     'ref': (ref.group(1).rstrip('.') if ref else ''), 'seen': (seen.group(1).strip() if seen else ''),
                     'section': section['title'] if section else '', 'sectionNum': section['num'] if section else '',
                     'chapter': chapter, 'stem': '', 'options': [], 'core': '', 'explain': '', 'note': '', 'page': pno + 1}
                q['answer'] = [a for x in q['answer'] for a in re.split(r'[,，]', x) if a]
                out.append(q)
                continue
            if q is None:
                continue
            letter = s0['text'].strip()
            if size == 9.5 and bold(s0) and re.fullmatch(r'[A-E]', letter) and s0['bbox'][0] < 80:
                left = [s for s in sp[1:] if s['bbox'][0] < 245]
                right = [s for s in sp[1:] if s['bbox'][0] >= 245]
                if kind != 'national':
                    left, right = sp[1:], []
                ot = text(left)
                correct = s0['color'] == GREEN or ot.startswith('✓')
                ot = ot.lstrip('✓ ').strip()
                ex = text(right)
                q['options'].append({'key': letter, 'text': ot, 'correct': correct, 'explain': ex})
                continue
            if t.startswith('核心觀念'):
                q['core'] = t.split('：', 1)[-1].strip(); q['_last'] = 'core'; continue
            if t.startswith('詳解'):
                q['explain'] = t.split('：', 1)[-1].strip(); q['_last'] = 'explain'; continue
            if t.startswith('註：') or t.startswith('註:'):
                q['note'] = t.split('：', 1)[-1].strip(); q['_last'] = 'note'; continue
            if not q['options']:
                q['stem'] = join(q['stem'], t)
                continue
            # continuation lines
            last = q.get('_last')
            if last in ('core', 'explain', 'note'):
                q[last] = join(q[last], t)
                continue
            o = q['options'][-1]
            left = [s for s in sp if s['bbox'][0] < 245]
            right = [s for s in sp if s['bbox'][0] >= 245]
            if kind != 'national':
                left, right = sp, []
            if left: o['text'] = join(o['text'], text(left))
            if right: o['explain'] = join(o['explain'], text(right))
    for q in out:
        q.pop('_last', None)
        for o in q['options']:
            o['explain'] = re.sub(r'^[✓✗]\s*', '', o['explain']).strip()
        if not q['answer']:
            q['answer'] = [o['key'] for o in q['options'] if o['correct']]
        # options whose letter is in the answer are correct
        for o in q['options']:
            o['correct'] = o['key'] in q['answer']
    return out


def layout_text(path):
    return subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout


BULLET = ''


def parse_forecast(path, tag):
    txt = layout_text(path)
    lines = txt.split('\n')
    preds, variants = [], []
    chapter, section = '', ''
    started = False
    mode = None
    i = 0
    cur = None
    var_buf = None
    while i < len(lines):
        raw = lines[i]
        ln = raw.strip()
        i += 1
        if not ln:
            continue
        if re.match(r'^第\s*\d+\s*章\s+\S', ln) and '....' not in ln:
            chapter = re.sub(r'^第\s*\d+\s*章\s*', '', ln).strip()
            started = True
            continue
        if not started or '....' in ln:
            continue
        m = re.match(r'^(\d+\.\d+)\s{2,}(.+?)(\s{3,}.*)?$', ln)
        if m and not ln.startswith('預測'):
            section = m.group(2).strip()
            mode = None
            continue
        if ln.startswith('國考已出過'):
            mode = 'past'; continue
        if ln.startswith('預測會怎麼變'):
            mode = 'var'; var_buf = None; continue
        if re.match(r'^預測題（\d+ 題）', ln):
            mode = 'pred'; continue
        if re.match(rf'^寄生蟲學\s+.*篇', ln) or re.fullmatch(r'\d+', ln):
            continue
        if mode == 'var':
            if ln.startswith(BULLET) or ln.startswith('•'):
                var_buf = {'section': section, 'chapter': chapter, 'text': ln.lstrip(BULLET + '• ').strip(), 'doc': tag}
                variants.append(var_buf)
            elif var_buf is not None:
                var_buf['text'] = join(var_buf['text'], ln)
            continue
        if mode == 'pred':
            m = re.match(r'^預測\s*(\d+)\s+(.*)$', ln)
            if m:
                cur = {'id': f'{tag}-P{m.group(1)}', 'kind': 'predicted', 'source': f'{"期中" if tag == "mid" else "期末"}國考預測題 {m.group(1)}',
                       'section': section, 'chapter': chapter, 'stem': m.group(2).strip(), '_opt': '', 'answer': [], 'explain': ''}
                preds.append(cur)
                continue
            if cur is None:
                continue
            m = re.match(r'^答案\s*([A-E](?:\s*[、,]\s*[A-E])*)\s*[｜|]\s*(.*)$', ln)
            if m:
                cur['answer'] = re.split(r'\s*[、,]\s*', m.group(1).strip())
                cur['explain'] = m.group(2).strip()
                cur['_done'] = True
                continue
            if cur.get('_done'):
                cur['explain'] = join(cur['explain'], ln)
                continue
            if ln.startswith('(A)') or cur['_opt']:
                cur['_opt'] = join(cur['_opt'], ln) if cur['_opt'] else ln
            else:
                cur['stem'] = join(cur['stem'], ln)
    for p in preds:
        parts = re.split(r'\(([A-E])\)\s*', p.pop('_opt'))
        opts = []
        for k in range(1, len(parts) - 1, 2):
            opts.append({'key': parts[k], 'text': re.sub(r'\s{2,}', ' ', parts[k + 1]).strip(), 'correct': parts[k] in p['answer'], 'explain': ''})
        p['options'] = opts
        p.pop('_done', None)
        p['explain'] = re.sub(r'\s{2,}', ' ', p['explain'])
    for v in variants:
        v['text'] = re.sub(r'\s{2,}', ' ', v['text'])
    return preds, variants


def parse_cards(path, tag):
    doc = fitz.open(path)
    cards = []
    section = ''
    for pno, page in enumerate(doc):
        ptxt = page.get_text()
        if '速記聯想表' not in ptxt and not cards:
            continue
        if re.search(r'第\s*2\s*章\s*國考出題熱度', ptxt):
            # cards end where chapter 2 starts (may share a page)
            pass
        # section headings on the page
        heads = []
        for row in rows_of(page):
            s0 = row['spans'][0]
            t = text(row['spans'])
            if round(s0['size'], 1) == 14.0 and s0['color'] == NAVY:
                m = re.match(r'(\d+\.\d+)\s*(.*)', t)
                if m: heads.append((row['cy'], m.group(2)))
            if round(s0['size'], 1) >= 19 and '國考出題熱度' in t:
                heads.append((row['cy'], '__END__'))
        tabs = page.find_tables().tables
        d = page.get_text('dict')
        spans = [s for b in d['blocks'] if not b['type'] for ln in b['lines'] for s in ln['spans'] if s['text'].strip()]
        stop = False
        for tb in tabs:
            if tb.col_count != 3: continue
            y = tb.bbox[1]
            sec = section
            for hy, ht in heads:
                if hy < y: sec = ht
            if sec == '__END__':
                stop = True; break
            for ri, row in enumerate(tb.rows):
                cells = []
                for cb in row.cells:
                    if cb is None: cells.append([]); continue
                    r = fitz.Rect(cb)
                    inside = [s for s in spans if r.contains(fitz.Point((s['bbox'][0] + s['bbox'][2]) / 2, (s['bbox'][1] + s['bbox'][3]) / 2))]
                    inside.sort(key=lambda s: (round((s['bbox'][1] + s['bbox'][3]) / 2 / 4), s['bbox'][0]))
                    cells.append(inside)
                if any(s['color'] == 0xffffff for c in cells for s in c):
                    continue
                front = text(cells[0]) if cells else ''
                if not front: continue
                star = '⭐' in front
                cards.append({'id': f'{tag}-C{len(cards) + 1}', 'doc': tag, 'section': sec,
                              'front': front.replace('⭐', '').strip(),
                              'back': runs(cells[1]) if len(cells) > 1 else [],
                              'why': runs(cells[2]) if len(cells) > 2 else [], 'star': star, 'page': pno + 1})
        for hy, ht in heads:
            if ht != '__END__': section = ht
        if stop or any(ht == '__END__' for _, ht in heads):
            break
    # tidy run text: merge wrapped lines
    for c in cards:
        for key in ('back', 'why'):
            for r in c[key]:
                r['t'] = r['t'].replace('\n', '')
    return cards


if __name__ == '__main__':
    src = sys.argv[1]
    out = {}
    nat = []
    for v in ['v1', 'v2', 'v3', 'v4']:
        qs = parse_exam_doc(f'{src}/{v}.pdf', 'national', lambda t: '國考題' in t)
        for q in qs: q['volume'] = v
        nat += qs
    school = parse_exam_doc(f'{src}/mid_review.pdf', 'school', lambda t: bool(re.search(r'^\d+\.\d+', t)) and False)
    out['national'] = nat
    mid = parse_exam_doc(f'{src}/mid_review.pdf', 'school', lambda t: '考古題詳解' in t or t.startswith('寄生蟲學概論（2 題）'))
    fin = parse_exam_doc(f'{src}/final_review.pdf', 'school', lambda t: '考古題詳解' in t)
    for q in mid: q['term'] = 'mid'
    for q in fin: q['term'] = 'final'
    out['school'] = mid + fin
    pm, vm = parse_forecast(f'{src}/mid_forecast.pdf', 'mid')
    pf, vf = parse_forecast(f'{src}/final_forecast.pdf', 'final')
    out['predicted'] = pm + pf
    out['variants'] = vm + vf
    out['cards'] = parse_cards(f'{src}/mid_forecast.pdf', 'mid') + parse_cards(f'{src}/final_forecast.pdf', 'final')
    json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
    for k, v in out.items():
        print(k, len(v))
