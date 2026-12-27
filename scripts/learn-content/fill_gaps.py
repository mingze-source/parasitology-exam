"""Makes every heading of the learning zone match what is written under it.

Run after own_notes.py:  python3 scripts/learn-content/fill_gaps.py
- 生活史: writes the steps for the species whose notes had no such section.
- Moves clinical / diagnosis / treatment paragraphs out of 形態辨識 to their own headings.
- Rebuilds tables and formulas that were lost or scrambled when the PDF was parsed.
- Puts the hand-drawn pictures under their headings (drawings.py).
- Removes references to chapters that only exist in the PDF.
Safe to run again. The texts are in fill_gaps_data.py.
"""
import json
import re
from pathlib import Path

from fill_gaps_data import CUTS, EXTRA, LIFE, MOVES, QUICK, RETAB, TITLES
from drawings import add_drawings
from life_scenes import scenes

ROOT = Path(__file__).resolve().parents[2] / 'content' / 'learn'
PHOTOS = '跑考圖片與來源'
NEW_TITLE = {'overview': '補充', 'lifecycle': '傳染與移行', 'clinical': '致病與臨床', 'diagnosis': '診斷與治療'}
TAB_ORDER = ['overview', 'morph', 'lifecycle', 'clinical', 'diagnosis']

LABEL = re.compile(r'(?:(?<=。)|(?<=；)|^)(?=(?:(?:皮膚型|內臟型|其他|人體內)?(?:診斷與治療|診斷|治療|預防|移行)|生活史|臨床順序|臨床|致病)：)')
AUTO = [(re.compile(r'^(?:人體內)?(?:生活史|移行)：'), 'lifecycle'), (re.compile(r'^(?:臨床順序|臨床|致病)：'), 'clinical'),
        (re.compile(r'^(?:皮膚型|內臟型|其他)?(?:診斷與治療|診斷|治療|預防)：'), 'diagnosis')]


# ---------------------------------------------------------------- text helpers
def plain(runs):
    return ''.join(r['t'] for r in runs or [])


def rich(text):
    """'**bold** text' -> runs"""
    return [{'t': t, 'b': 1} if i % 2 else {'t': t} for i, t in enumerate(text.split('**')) if t]


def table(*rows):
    return {'type': 'table', 'header': True, 'rows': [[rich(c if (i and j) or not c else f'**{c}**') for j, c in enumerate(r)] for i, r in enumerate(rows)]}


def text_of(b):
    if b['type'] in ('p', 'li', 'h3'):
        return plain(b['runs'])
    if b['type'] == 'table':
        return ''.join(plain(c) for row in b['rows'] for c in row)
    if b['type'] == 'callout':
        return plain(b['title']) + ''.join(text_of(x) for x in b['blocks'])
    return ''


def cut(runs, at):
    """Splits runs at the given character offsets."""
    out, cur, pos, at = [], [], 0, sorted(a for a in set(at) if a > 0)
    for r in runs:
        t = r['t']
        while at and pos <= at[0] < pos + len(t):
            k = at.pop(0) - pos
            if t[:k]:
                cur.append({**r, 't': t[:k]})
            out.append(cur)
            cur, t, pos = [], t[k:], pos + k
        if t:
            cur.append({**r, 't': t})
        pos += len(t)
    return [x for x in out + [cur] if x]


def tidy_end(runs):
    last = runs[-1]
    if last['t'].endswith('；'):
        last['t'] = last['t'][:-1] + '。'
    return runs


# ---------------------------------------------------------------- fixes for every page
REFS = [(re.compile(p), s) for p, s in [
    (r'相關國考題：[\d.]+ 節(?:（[^）]*）)?。?', ''), (r'（國考 Q[\d.]+）', ''), (r'（見國考題 [\d.]+ 節）', ''),
    (r'，見第 ?\d ?章(?=）)', ''), (r'（見?第 ?\d ?章）', ''),
    (r'下表為總覽，之後依蟲種、時期逐一附示意圖與照片。', '下表為總覽，各時期的特徵寫在後面。'),
    (r'chig ger', 'chigger'),
]]
# A ⭐ that was printed over the middle of a word goes to the end of its cell or sentence.
MID_STAR = re.compile(r'(?<=[發營動])⭐(?=[燒養感])|^⭐(?=糞便中若見卵)')


def fix_runs(runs):
    moved = False
    text = plain(runs)
    if any(p.search(text) for p, _ in REFS):
        for p, s in REFS:
            for r in runs:
                r['t'] = p.sub(s, r['t'])
    for i, r in enumerate(runs):
        t = MID_STAR.sub('', r['t'])
        # the star can also be the first or last character of a run
        if i and re.match(r'⭐[燒養感]', r['t']) and re.search(r'[發營動]$', runs[i - 1]['t']):
            t = r['t'][1:]
        if i + 1 < len(runs) and r['t'].endswith('⭐') and re.search(r'[發營動]⭐$', r['t']) and re.match(r'[燒養感]', runs[i + 1]['t']):
            t = r['t'][:-1]
        moved |= t != r['t']
        r['t'] = t
    out = [r for r in runs if r['t']]
    if moved:
        out.append({'t': '⭐'})
    return out


def fix_blocks(blocks):
    out = []
    for b in blocks:
        if b['type'] in ('p', 'li', 'h3'):
            b['runs'] = fix_runs(b['runs'])
            if not plain(b['runs']).strip():
                continue
        elif b['type'] == 'table':
            b['rows'] = [[fix_runs(c) if c else c for c in row] for row in b['rows']]
            # 節 pointed to the chapters of the PDF
            if plain(b['rows'][0][-1]) == '節':
                b['rows'] = [row[:-1] for row in b['rows']]
        elif b['type'] == 'callout':
            b['blocks'] = fix_blocks(b['blocks'])
            first = b['blocks'][0] if b['blocks'] else None
            # "Gnathostoma" + "spinigerum": the second half of the name fell into the text
            if first and first['type'] == 'p' and re.fullmatch(r'(?:mandrillaris|latum|spinigerum)', text_of(first).strip()):
                b['title'][-1]['t'] += ' ' + text_of(first).strip()
                b['blocks'].pop(0)
        out.append(b)
    return out


STAINS = table(
    ('染色', '用途', '判讀'),
    ('Trichrome（Wheatley）', '腸道原蟲活動體、囊體的核構造（阿米巴、鞭毛蟲）', '細胞質藍綠至紫、核與類染色體紅紫、背景綠'),
    ('鐵蘇木精（iron hematoxylin）', '同上（經典法）', '核與內含物藍黑'),
    ('改良抗酸（modified Kinyoun／Ziehl-Neelsen）⭐', '**隱孢、環孢、等孢子蟲卵囊**', 'carbol fuchsin → 1% 硫酸脫色 → 亞甲藍復染：**卵囊紅、背景藍**；環孢著色不一'),
    ('改良三色（chromotrope 2R，Weber）', '**微孢子蟲**孢子', '孢子粉紅、帶狀腰帶'),
    ('Giemsa', '血液寄生蟲', '瘧原蟲核紅、細胞質藍'),
    ('Hematoxylin（Delafield）', '微絲蟲', '看鞘與尾核'),
    ('Hansel', '尿液嗜酸性球', '非寄生蟲專用'))
INSECTS = [
    table(('', '昆蟲綱（Insecta）', '蛛形綱（Arachnida）'), ('腳', '**3 對（6 隻）**', '**成蟲 4 對（8 隻）**（幼蟲 3 對）'),
          ('體節', '**頭、胸、腹 3 部**', '**頭胸部、腹部 2 部**（蟎類不分節）'), ('觸角', '**有**（1 對）', '**無**'), ('翅', '常有（2 對）', '**無**'),
          ('醫學重要類群', '蚊、蠓、蚋、白蛉、虻、蠅、獵蝽（錐鼻蟲）、臭蟲、蚤、蝨、蜚蠊', '真蜱（硬蜱、軟蜱）、蟎（恙蟎、疥蟎、塵蟎、毛囊蟎）')),
    table(('變態', '過程', '代表'), ('完全變態（holometabolous）', '卵 → 幼蟲 → **蛹** → 成蟲', '蚊、蠅、家蠅、蚋、蚤'),
          ('不完全變態', '卵 → 若蟲（nymph）→ 成蟲', '**蝨、臭蟲、錐鼻蟲、蟑螂**'), ('無變態', '外形只是長大', '衣魚'),
          ('蜱蟎', '卵 → 幼蟲（6 足）→ 若蟲（8 足）→ 成蟲（8 足）', '硬蜱、軟蜱、恙蟎'))]
BRUCEI = [
    table(('', '岡比亞錐蟲 T. b. gambiense', '羅德西亞錐蟲 T. b. rhodesiense'), ('分布', '**西非、中非**', '**東非**'),
          ('病媒', 'G. palpalis（河邊）', 'G. morsitans（草原）'), ('保蟲宿主', '主要是人', '主要是動物（羚羊、牛）'), ('致病力', '較低', '較高'),
          ('病程', '**慢性**，數月至數年；典型睡眠病', '**急性**，3–9 個月；常在 CNS 侵犯前即死於心臟衰竭'), ('Winterbottom 徵候', '**有（特有）**', '少')),
    table(('分期', '表現'), ('第一期：錐蟲下疳', '叮咬處 3–4 cm 疼痛紅腫硬結、中央紅點（分裂中的錐鞭毛體引起），約 3 週自行消退'),
          ('第二期：血液淋巴期', '寄生蟲血症（週期性）、發燒、倦怠、頭痛、食慾不振、噁心嘔吐、全身無力；淋巴結腫大，**後頸三角淋巴結腫大＝Winterbottom 徵候**；Kerandel 徵候（深部組織受壓後延遲出現的劇痛）⭐'),
          ('第三期：中樞神經期', '腦膜腦炎：表情呆滯、人格改變、消瘦、半身不遂、大小便失禁、**白天嗜睡（睡眠病）**、過食，最後昏迷死亡'))]


def replace_table(blocks, new, marker):
    """Puts `new` where the scrambled table (one with cells that were never filled) stood."""
    for i, b in enumerate(blocks):
        if b['type'] == 'table' and marker in text_of(b) and any(not c for row in b['rows'][1:] for c in row):
            blocks[i:i + 1] = json.loads(json.dumps(new))
            return


def fix_topic(doc):
    parts = {p['title'].split(' ')[0]: p for p in doc['parts']}
    if doc['id'] == 't-stool' and not parts['2.6']['blocks']:
        rows = parts['2.5']['blocks'][0]['rows']
        k = next(i for i, r in enumerate(rows) if plain(r[0]) == '方法')
        other = rows[k:]
        tape = next(i for i, r in enumerate(other) if plain(r[0]).startswith('膠帶法'))
        other[tape:tape + 2] = [[rich('**膠帶法（玻璃紙膠帶，Scotch tape／cellophane tape）**⭐'),
                                 rich('**蟯蟲卵**（帶絛蟲卵亦可）；**早上起床、排便與洗澡前**黏肛門周圍，貼在玻片上鏡檢；連續 3 天')]]
        parts['2.5']['blocks'][0] = STAINS
        parts['2.6']['blocks'] = [{'type': 'table', 'header': True, 'rows': other}]
    if doc['id'] == 't-blood':
        for b in parts['3.2']['blocks']:
            t = text_of(b)
            if t.startswith('其中 一般'):
                b['runs'] = rich('**寄生率（%）＝被寄生的紅血球數 ÷ 計數的紅血球總數 × 100%**。一般至少計數 500–2,000 個紅血球；多重感染的紅血球只算一個。')
            elif t.startswith('其中 白血球'):
                b['runs'] = rich('**每 µL 血液的蟲數＝計得的蟲數 ÷ 計得的白血球數 × 每 µL 白血球數**。白血球數未知時以 8,000/µL 估算；計到 200 個白血球（蟲少時計到 500 個）。')


# ---------------------------------------------------------------- species pages
def destination(sid, text):
    for start, tab in MOVES.get(sid, []):
        if text.startswith(start):
            return tab
    return next((tab for pat, tab in AUTO if pat.match(text)), None)


def pieces(sid, block):
    text = text_of(block)
    at = [m.start() for m in LABEL.finditer(text)] + [text.find(c) for c in CUTS.get(sid, []) if c in text]
    return [{'type': block['type'], 'runs': tidy_end(r)} for r in cut(block['runs'], at)]


def regroup(doc):
    sid = doc['id']
    moved = {}
    for part in doc['parts']:
        tabs = ('morph', 'overview', 'lifecycle') if sid == 't-vaginalis' else ('morph', 'overview')
        if part['shared'] or part['title'] == PHOTOS or part['tab'] not in tabs:
            continue
        # In 概述 only the paragraphs named in MOVES leave; a summary may touch on everything.
        listed = [s for s, _ in MOVES.get(sid, [])]

        def sort(blocks, inside=False):
            keep = []
            for b in blocks:
                if b['type'] == 'callout' and b.get('card'):
                    b['blocks'] = sort(b['blocks'], True)
                    keep.append(b)
                    continue
                if part['tab'] == 'overview' and not any(text_of(b).startswith(s) for s in listed):
                    keep.append(b)
                    continue
                for x in (pieces(sid, b) if b['type'] in ('p', 'li') and part['tab'] == 'morph' else [b]):
                    tab = destination(sid, text_of(x))
                    if tab and tab != part['tab']:
                        moved.setdefault(tab, []).append(({**x, 'type': 'li'} if x['type'] == 'p' and inside else x, part['ref']))
                    else:
                        keep.append(x)
            return keep

        part['blocks'] = sort(part['blocks'])
    for tab, items in moved.items():
        blocks = [b for b, _ in items]
        own = [p for p in doc['parts'] if p['tab'] == tab and not p['shared']]
        title = '概述' if tab == 'overview' and not own else EXTRA.get(sid, NEW_TITLE[tab]) if tab == 'overview' else NEW_TITLE[tab]
        same = next((p for p in own if p['title'] == title), None)
        if same:
            same['blocks'] += blocks
        else:
            at = max([i for i, p in enumerate(doc['parts']) if p in own], default=-1) + 1 if own else len(doc['parts'])
            doc['parts'].insert(at, {'title': title, 'tab': tab, 'blocks': blocks, 'ref': items[0][1], 'shared': False})
    doc['parts'] = [p for p in doc['parts'] if p['blocks']]


def add_part(doc, tab, blocks, title=None):
    title = title or NEW_TITLE[tab]
    if any(p['title'] == title and p['tab'] == tab for p in doc['parts']):
        return
    ref = next(p['ref'] for p in doc['parts'] if not p['shared'] and p['title'] != PHOTOS)
    doc['parts'].append({'title': title, 'tab': tab, 'blocks': json.loads(json.dumps(blocks)), 'ref': ref, 'shared': False})


def find(doc, start):
    return next((b for p in doc['parts'] for b in p['blocks'] if text_of(b).startswith(start)), None)


def fix_species(doc):
    sid = doc['id']
    for p in doc['parts']:
        p['title'] = TITLES.get((sid, p['title']), p['title'])
        if p['title'] == '補充':
            p['title'] = EXTRA.get(sid, '補充')
        p['tab'] = RETAB.get((sid, p['title']), p['tab'])
    if sid == 't-brucei':
        for p in doc['parts']:
            replace_table(p['blocks'], BRUCEI, 'Winterbottom')
    if sid == 'ascaris':
        # four kinds of eggs were listed under 成蟲
        adult = next(p for p in doc['parts'] if p['title'].startswith('成蟲'))
        eggs = [b for b in adult['blocks'] if text_of(b).startswith('蟲卵四型')]
        if eggs:
            adult['blocks'] = [b for b in adult['blocks'] if b not in eggs]
            doc['parts'].insert(doc['parts'].index(adult), {'title': '蟲卵四型', 'tab': 'morph', 'blocks': eggs, 'ref': adult['ref'], 'shared': False})
    if sid == 'strongyloides':
        # the comparison with 鉤蟲 was listed under 福氏桿線蟲
        for i, p in enumerate(doc['parts']):
            if p['title'].startswith('福氏桿線蟲') and p['blocks'][-1]['type'] == 'table':
                doc['parts'].insert(i, {'title': '和鉤蟲幼蟲怎麼分', 'tab': 'morph', 'blocks': [p['blocks'].pop()], 'ref': p['ref'], 'shared': False})
                break
    if sid == 'babesia':
        for p in doc['parts']:
            for b in p['blocks']:
                if '（IFA）（1953' in text_of(b):
                    b['runs'] = rich('診斷：血液厚／薄片 Giemsa（Wright-Giemsa）或 Liu’s 染色（1953 年臺大劉禎輝教授發明，快速簡便）；**厚片篩檢、薄片看形態**；間接螢光抗體（IFA）、PCR；動物接種用倉鼠（hamster）。治療：**Atovaquone＋Azithromycin**；重症 Clindamycin＋Quinine，必要時輸血或換血。臨床：發燒、寒顫、盜汗、肌痛、疲倦、肝脾腫大、溶血性貧血、血小板減少；多數為無症狀或輕症，高寄生率時才明顯溶血。')
    if sid == 'dracunculus':
        for p in doc['parts']:
            for c in p['blocks']:
                for b in c.get('blocks', []):
                    if text_of(b).startswith('照片來源有限'):
                        b['runs'] = rich('身體平滑乳白、前端有小三角形口；雄 20–40 mm、**雌 70–120 cm**，是最長的人體線蟲。')
    regroup(doc)
    if sid in QUICK:
        doc['quick'] = QUICK[sid]
    if sid in LIFE:
        doc['lifecycle']['chains'] = [steps for _, steps in LIFE[sid]]
        doc['lifecycle']['chainLabels'] = [label for label, _ in LIFE[sid]]
        doc['lifecycle']['scenes'] = scenes(sid)
        assert [len(s['steps']) for s in doc['lifecycle']['scenes']] == [len(steps) for _, steps in LIFE[sid]], sid


def swap_echinostoma(docs):
    """棘口吸蟲's own paragraph was on 異形科吸蟲's page, and 異形科's summary on 棘口吸蟲's."""
    het, ech = docs['heterophyids'], docs['echinostoma']
    para = None
    for p in het['parts']:
        for b in list(p['blocks']):
            if text_of(b).startswith('伊羅棘口吸蟲（Echinostoma'):
                para = b
                p['blocks'].remove(b)
    if para:
        at = text_of(para).find('人雙口吸蟲')
        overview = next(p for p in ech['parts'] if p['title'] == '概述')
        overview['blocks'] = [{'type': 'p', 'runs': r} for r in cut(para['runs'], [at])]
        ech['stars'] = []


def share_paragraphs(docs):
    """Paragraphs the notes wrote once for a group of worms, next to only one of them."""
    dip = docs['dipylidium']
    src, cure = find(dip, '短小包膜絛蟲症'), find(dip, '治療：Praziquantel')
    for sid in ('h-nana', 'h-diminuta'):
        if src and cure:
            add_part(docs[sid], 'clinical', [src])
            add_part(docs[sid], 'diagnosis', [cure])
    if src:
        for p in dip['parts']:
            p['blocks'] = [b for b in p['blocks'] if b is not src]
    for tab in ('clinical', 'diagnosis'):
        add_part(docs['wuchereria'], tab, next(p for p in docs['brugia']['parts'] if p['tab'] == tab)['blocks'])


def restar(doc):
    for s in doc['stars']:
        s['runs'] = fix_runs(s['runs'])
        key = plain(s['runs'])[:30]
        for p in doc['parts']:
            if not p['shared'] and any(key in text_of(b) for b in p['blocks']):
                s['part'] = p['title']
                break


def search_text(b):
    if b['type'] == 'table':
        return '\n'.join(' | '.join(plain(c) for c in row) for row in b['rows'])
    if b['type'] == 'callout':
        return plain(b['title']) + '\n' + '\n'.join(search_text(x) for x in b['blocks'])
    if b['type'] == 'drawing':
        return b['title'] + '：' + '；'.join(t for _, _, t in b['labels'])
    if b['type'] == 'drawings':
        return b['title'] + '：' + '；'.join(f"{i['name']}：{i['text']}" for i in b['items'])
    return plain(b.get('runs'))


def rebuild_search(docs, topics):
    path = ROOT / 'search.json'
    data = json.loads(path.read_text(encoding='utf8'))
    rest = [c for c in data['chunks'] if c['kind'] not in ('species', 'topic')]
    chunks = []
    for kind, group in (('species', docs), ('topic', topics)):
        for doc in group.values():
            name = doc.get('zh') or doc['title']
            for p in doc['parts']:
                text = '\n'.join(filter(None, (search_text(b) for b in p['blocks'])))
                if text.strip() and p['title'] != PHOTOS and (not p['shared'] or p['title'] == '口訣與整理'):
                    chunks.append({'kind': kind, 'id': doc['id'], 'title': f"{name}｜{p['title']}", 'ref': p['ref'], 'text': text})
            if doc['id'] in LIFE:
                text = '\n'.join((f'{label}：' if label else '') + ' → '.join(steps) for label, steps in LIFE[doc['id']])
                chunks.append({'kind': kind, 'id': doc['id'], 'title': f'{name}｜生活史', 'ref': doc['refs'][0], 'text': text})
    data['chunks'] = chunks + rest
    save(path, data)


def save(path, value):
    old = path.read_text(encoding='utf8')
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + old[len(old.rstrip('\n')):], encoding='utf8')


def main():
    load = lambda d: {p.stem: json.loads(p.read_text(encoding='utf8')) for p in sorted((ROOT / d).glob('*.json'))}
    docs, topics = load('species'), load('topics')
    for doc in [*docs.values(), *topics.values()]:
        for p in doc['parts']:
            p['blocks'] = fix_blocks(p['blocks'])
            if '分類與基本構造' in p['title']:
                replace_table(p['blocks'], INSECTS, '昆蟲綱')
    for t in topics.values():
        fix_topic(t)
    swap_echinostoma(docs)
    for d in docs.values():
        fix_species(d)
    share_paragraphs(docs)
    for d in docs.values():
        restar(d)
    add_drawings(docs, topics)
    for folder, group in (('species', docs), ('topics', topics)):
        for k, v in group.items():
            save(ROOT / folder / f'{k}.json', v)
    rebuild_search(docs, topics)
    # A new version of the notes may word a paragraph differently; then MOVES needs a look.
    missing = [(s, k) for s, rows in MOVES.items() for k, _ in rows if not any(find(docs[x], k) for x in (s, 'h-nana'))]
    if missing:
        print('not found:', missing)


if __name__ == '__main__':
    main()
