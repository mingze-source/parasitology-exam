# -*- coding: utf-8 -*-
"""Assemble the learning-zone content from the parsed notes and questions.

python3 build_content.py <parsed_dir> <out_content_dir>
  parsed_dir: v1.json … v4.json, questions.json, img/
  out:        index.json, species/<id>.json, topics/<id>.json, questions.json, cards.json,
              compare.json, search.json, img/*.webp
"""
import json, os, re, shutil, sys, collections, hashlib
from registry import SPECIES, TOPICS, UNITS, GROUPS, SOURCES
from curated import MALARIA_COLS, LIFECYCLES, EGG_SIZES, HOTSPOTS

SRC, OUT = sys.argv[1], sys.argv[2]
VOL_TITLES = {'v1': '冊一 總論與檢驗技術', 'v2': '冊二 原蟲', 'v3': '冊三 吸蟲與絛蟲', 'v4': '冊四 線蟲與節肢動物'}

vols = {v: json.load(open(f'{SRC}/{v}.json')) for v in ['v1', 'v2', 'v3', 'v4']}
SEC = {}
for v, d in vols.items():
    for ch in d['chapters']:
        for s in ch['sections']:
            s['_chapter'] = ch['title']
            SEC[(v, s['num'])] = s


def rt(runs):
    return ''.join(r['t'] for r in (runs or []))


def block_text(b):
    t = b['type']
    if t in ('p', 'li', 'h3'): return rt(b['runs'])
    if t == 'table': return '\n'.join(' | '.join(rt(c) for c in row) for row in b['rows'])
    if t == 'callout': return rt(b.get('title')) + '\n' + '\n'.join(block_text(x) for x in b['blocks'])
    if t == 'figure': return b.get('caption', '')
    return ''


def clean_title(t):
    return t.replace('⭐', '').strip()


def split_parts(blocks):
    """Split a section into [intro, (h3, blocks)...]"""
    intro, parts, cur = [], [], None
    for b in blocks:
        if b['type'] == 'h3':
            cur = {'title': clean_title(rt(b['runs'])), 'star': '⭐' in rt(b['runs']), 'blocks': []}
            parts.append(cur)
        elif cur is None:
            intro.append(b)
        else:
            cur['blocks'].append(b)
    return intro, parts


TAB_RULES = [
    ('lifecycle', r'生活史|傳染|Life Cycle'),
    ('clinical', r'致病|臨床|病變|症候|疾病|Clinical|Pathogen'),
    ('diagnosis', r'診斷|治療|防治|預防|Diagnosis|Treatment'),
]


def tab_of(title):
    for tab, pat in TAB_RULES:
        if re.search(pat, title): return tab
    return 'morph'


SHARED_TAB = {
    ('v2', '5.1'): 'overview', ('v2', '5.2'): 'lifecycle', ('v2', '5.3'): 'clinical', ('v2', '5.4'): 'diagnosis',
    ('v2', '5.7'): 'diagnosis', ('v2', '4.1'): 'morph', ('v4', '4.2'): 'overview',
}

used_images = set()


def collect_images(blocks):
    for b in blocks:
        if b['type'] == 'figure' and b.get('file'):
            used_images.add(b['file'])
            for t in b.get('tiles', []) or []:
                used_images.add(t['file'])
        if b['type'] == 'callout':
            collect_images(b['blocks'])


def strip_block(b):
    b = dict(b)
    b.pop('page', None) if b['type'] not in ('figure',) else None
    if b['type'] == 'figure':
        b.pop('bbox', None)
    if b['type'] == 'callout':
        b['blocks'] = [strip_block(x) for x in b['blocks']]
    return b


def src_ref(v, num):
    s = SEC[(v, num)]
    return {'vol': v, 'volTitle': VOL_TITLES[v], 'num': num, 'title': s['title'], 'chapter': s['_chapter'], 'page': s.get('page')}


# ------------------------------------------------------------------ name matching
def norm(s):
    return s.lower().replace('ü', 'u').replace('ä', 'a').replace('ö', 'o')


NAME_INDEX = []  # (alias_norm, species_id)
for s in SPECIES:
    names = {s['zh'], s['latin']} | set(s['aliases'])
    lat = s['latin'].split()
    if len(lat) >= 2 and lat[1] not in ('spp.', 'sp.'):
        names.add(f'{lat[0][0]}. {lat[1]}')
        names.add(f'{lat[0][0]}.{lat[1]}')
    for a in list(names):
        if re.match(r'^[A-Z][a-z]+ [a-z]+', a):
            p = a.split()
            names.add(f'{p[0][0]}. {p[1]}')
    for n in names:
        n = n.strip()
        if len(n) < 2: continue
        if re.fullmatch(r'[A-Za-z.\s]+', n) and len(n) < 5: continue
        NAME_INDEX.append((norm(n), s['id']))
# Disease names and other wordings used in exam questions; used for tagging only
# (not shown as "也稱" on species pages).
TAG_ONLY_NAMES = {
    'e-histolytica': ['Amebic liver abscess', '阿米巴肝膿瘍', '阿米巴痢疾'],
    'balantidium': ['balantidiasis', '大腸纖毛蟲症'],
    'toxoplasma': ['Toxoplasmosis', '弓漿蟲症'],
    'tick': ['萊姆病', 'Lyme disease'],
    'p-falciparum': ['黑水熱', 'blackwater fever', 'Black water fever', '腦性瘧'],
}
for sid, ns in TAG_ONLY_NAMES.items():
    for n in ns:
        NAME_INDEX.append((norm(n), sid))
MALARIA_IDS = ['p-falciparum', 'p-vivax', 'p-ovale', 'p-malariae']
NAME_INDEX.sort(key=lambda x: -len(x[0]))
GENERIC = {'Hookworm'.lower()}


def find_species(text):
    """Species mentioned in text, longest alias first; returns ids in order of first appearance."""
    t = norm(text)
    used = [False] * len(t)
    hits = []
    for alias, sid in NAME_INDEX:
        start = 0
        while True:
            i = t.find(alias, start)
            if i < 0: break
            j = i + len(alias)
            # latin words must match on word boundaries
            if re.match(r'[a-z]', alias[:1]):
                if (i > 0 and re.match(r'[a-z]', t[i - 1])) or (j < len(t) and re.match(r'[a-z]', t[j])):
                    start = j; continue
            if not any(used[i:j]):
                for k in range(i, j): used[k] = True
                hits.append((i, sid))
            start = j
    hits.sort()
    out = []
    for _, sid in hits:
        if sid not in out: out.append(sid)
    # "瘧疾／瘧原蟲／Plasmodium" without a named species: the question is about all four
    if not any(m in out for m in MALARIA_IDS + ['p-knowlesi']) and re.search(r'瘧原蟲|瘧疾|plasmodium|malaria', t):
        out += MALARIA_IDS
    return out


SPECIES_BY_ID = {s['id']: s for s in SPECIES}

# Plasmodium quick cards straight from the notes' comparison tables (冊二 5.2 and 5.5)
MALARIA = {}
for sid, (zh_col, abbr) in MALARIA_COLS.items():
    quick = {}
    for num in ('5.2', '5.5'):
        for b in SEC[('v2', num)]['blocks']:
            if b['type'] != 'table': continue
            head = [rt(c) for c in b['rows'][0]]
            idx = next((i for i, h in enumerate(head) if h.startswith(zh_col)), None)
            if idx is None: continue
            for row in b['rows'][1:]:
                if idx < len(row) and row[0] is not None:
                    k = rt(row[0]).strip(); v = rt(row[idx]).strip()
                    if k and v and k not in quick: quick[k] = v
    MALARIA[sid] = {'quick': quick, 'compare': {'column': zh_col}}

SEC_OWNERS = collections.defaultdict(list)
for s in SPECIES:
    for v, num, prefix in s['segs']:
        SEC_OWNERS[(v, num)].append(s['id'])


# ------------------------------------------------------------------ build species
os.makedirs(f'{OUT}/species', exist_ok=True)
os.makedirs(f'{OUT}/topics', exist_ok=True)
os.makedirs(f'{OUT}/img', exist_ok=True)

search_chunks = []
species_index = []
species_text = {}


def make_parts(sid, v, num, prefix, kind):
    s = SEC[(v, num)]
    intro, parts = split_parts(s['blocks'])
    out = []
    if prefix:
        keep_parts = [p for p in parts if p['title'].startswith(prefix)]
        # callouts that ended up in another species' part are general (口訣 etc.) -> keep
        extra = [b for p in parts if not p['title'].startswith(prefix) for b in p['blocks'] if b['type'] == 'callout']
    else:
        keep_parts, extra = parts, []
    if intro:
        out.append({'title': '概述' if kind == 'own' else s['title'], 'tab': 'overview' if kind == 'own' else SHARED_TAB.get((v, num), 'overview'),
                    'blocks': [strip_block(b) for b in intro], 'ref': src_ref(v, num), 'shared': kind != 'own'})
    for p in keep_parts:
        if not p['blocks']:
            continue  # a heading that only names the species (e.g. 惡性瘧原蟲（Plasmodium falciparum）)
        title = p['title']
        tab = tab_of(title) if kind == 'own' else SHARED_TAB.get((v, num), tab_of(title))
        if kind == 'own' and prefix and title.startswith(prefix):
            short = title[len(prefix):].strip(' 　') or title
            title = short if short and not short.startswith('（') else title
        out.append({'title': title, 'star': p['star'], 'tab': tab, 'blocks': [strip_block(b) for b in p['blocks']], 'ref': src_ref(v, num), 'shared': kind != 'own'})
    if extra:
        out.append({'title': '口訣與整理', 'tab': 'morph', 'blocks': [strip_block(b) for b in extra], 'ref': src_ref(v, num), 'shared': True})
    return out


def figures_in(parts):
    figs = []

    def walk(bs, part):
        for b in bs:
            if b['type'] == 'figure' and b.get('file'):
                figs.append(dict(b, part=part['title'], tab=part['tab']))
            if b['type'] == 'callout': walk(b['blocks'], part)
    for p in parts: walk(p['blocks'], p)
    return figs


def stars_in(parts):
    out = []

    def walk(bs, p):
        for b in bs:
            if b['type'] in ('p', 'li') and '⭐' in rt(b['runs']):
                out.append({'runs': b['runs'], 'part': p['title']})
            if b['type'] == 'callout': walk(b['blocks'], p)
    for p in parts:
        if not p['shared']: walk(p['blocks'], p)
    return out


def lifecycle_steps(parts):
    """Arrow chains from life-cycle text: list of chains, each a list of steps."""
    chains = []
    for p in parts:
        if p['tab'] != 'lifecycle' and not re.search(r'生活史', p['title']): continue
        for b in p['blocks']:
            if b['type'] in ('p', 'li'):
                t = rt(b['runs'])
                if t.count('→') >= 2:
                    steps = [x.strip(' ；;。') for x in t.split('→') if x.strip()]
                    chains.append(steps)
    return chains


for s in SPECIES:
    sid = s['id']
    parts = []
    for v, num, prefix in s['segs']:
        parts += make_parts(sid, v, num, prefix, 'own')
    own_refs = [src_ref(v, num) for v, num, _ in s['segs']]
    shared_parts = []
    for v, num in s['shared']:
        if any(v == a and num == b for a, b, _ in s['segs']): continue
        shared_parts += make_parts(sid, v, num, None, 'shared')
    allparts = parts + shared_parts
    for p in allparts:
        collect_images(p['blocks'])
    figs = figures_in(parts)
    shared_figs = figures_in(shared_parts)
    text = '\n'.join(block_text(b) for p in parts for b in p['blocks'])
    species_text[sid] = text + '\n' + '\n'.join(block_text(b) for p in shared_parts for b in p['blocks'])
    # thumbnail: first photo tile in the morphology parts, else first figure
    thumb = None
    for f in figs:
        if f.get('tiles'):
            thumb = f['tiles'][0]['file']; break
    if not thumb:
        for f in figs:
            if not f['source'].get('drawn'):
                thumb = f['file']; break
    if not thumb and figs:
        thumb = figs[0]['file']
    stages = [p['title'] for p in parts if p['tab'] == 'morph' and not p['shared']]
    lc_fig = next((f for f in figs + shared_figs if '生活史' in f.get('caption', '')), None)
    quick = dict(s['quick'])
    if sid in MALARIA:
        quick = MALARIA[sid]['quick']
    doc = {
        'id': sid, 'zh': s['zh'], 'latin': s['latin'], 'aliases': s['aliases'], 'group': s['group'], 'family': s['family'],
        'unit': s['unit'], 'refs': own_refs, 'quick': quick, 'tags': s['tags'], 'similar': s['similar'], 'star': s['star'],
        'parts': allparts, 'stars': stars_in(parts), 'lifecycle': {
            'figure': lc_fig['file'] if lc_fig else None, 'caption': lc_fig['caption'] if lc_fig else None,
            'source': lc_fig['source'] if lc_fig else None, 'chains': lifecycle_steps(allparts),
            'interactive': LIFECYCLES.get(sid) or (LIFECYCLES.get('plasmodium') if sid.startswith('p-') else None),
        },
        'malaria': MALARIA.get(sid, {}).get('compare'),
        'hotspots': {k: v for k, v in HOTSPOTS.items() if k.split('#')[0] in {t['file'] for f in figs for t in f.get('tiles', [])} | {f['file'] for f in figs}},
    }
    species_index.append({
        'id': sid, 'zh': s['zh'], 'latin': s['latin'], 'aliases': s['aliases'], 'group': s['group'], 'family': s['family'],
        'unit': s['unit'], 'tags': s['tags'], 'similar': s['similar'], 'star': s['star'], 'thumb': thumb,
        'stages': stages, 'photos': sum(len(f.get('tiles') or []) or (0 if f['source'].get('drawn') else 1) for f in figs),
        'figures': len(figs), 'refs': own_refs,
    })
    json.dump(doc, open(f'{OUT}/species/{sid}.json', 'w'), ensure_ascii=False)
    for p in parts:
        txt = '\n'.join(block_text(b) for b in p['blocks'])
        if txt.strip():
            search_chunks.append({'kind': 'species', 'id': sid, 'title': f"{s['zh']}｜{p['title']}", 'ref': p['ref'], 'text': txt})

# ------------------------------------------------------------------ topics
topic_index = []
for tid, title, unit, secs in TOPICS:
    parts = []
    for v, num in secs:
        s = SEC[(v, num)]
        intro, ps = split_parts(s['blocks'])
        blocks = [strip_block(b) for b in s['blocks']]
        parts.append({'title': f"{num} {s['title']}", 'tab': 'overview', 'blocks': blocks, 'ref': src_ref(v, num), 'shared': False})
        collect_images(s['blocks'])
    json.dump({'id': tid, 'title': title, 'unit': unit, 'parts': parts}, open(f'{OUT}/topics/{tid}.json', 'w'), ensure_ascii=False)
    topic_index.append({'id': tid, 'title': title, 'unit': unit, 'refs': [src_ref(v, n) for v, n in secs]})
    for p in parts:
        search_chunks.append({'kind': 'topic', 'id': tid, 'title': f"{title}｜{p['title']}", 'ref': p['ref'], 'text': '\n'.join(block_text(b) for b in p['blocks'])})

# ------------------------------------------------------------------ questions
Q = json.load(open(f'{SRC}/questions.json'))


def q_text(q, correct_only=False):
    opts = [o for o in q['options'] if (o['correct'] or not correct_only)]
    return ' '.join([q['stem']] + [o['text'] for o in opts] + [q.get('core', ''), q.get('explain', '')])


def tag_question(q):
    primary = find_species(q['stem'] + ' ' + ' '.join(o['text'] for o in q['options'] if o['correct']) + ' ' + q.get('core', ''))
    related = find_species(q_text(q) + ' ' + ' '.join(o.get('explain', '') for o in q['options']))
    if q['kind'] == 'national' and q.get('ref'):
        vol = q['volume']
        owners = SEC_OWNERS.get((vol, q['ref']), [])
        if owners:
            # the notes section a national question points to may cover several species;
            # only add the ones the question itself is about
            chosen = [o for o in owners if o in related] or ([] if primary else owners)
            for o in chosen:
                if o not in primary: primary.append(o)
    if not primary:
        primary = find_species(q.get('section', ''))
    return primary, [r for r in related if r not in primary]


UNIT_RULES = [
    ('arthropod', r'節肢|病媒|蚊|蠅|蚤|蝨|蜱|蟎'), ('tissnema', r'組織與血液線蟲|絲蟲|旋毛|住血線蟲|顎口'),
    ('intnema', r'線蟲'), ('cestode', r'絛蟲'), ('lungblood', r'肺吸蟲|血吸蟲'), ('liverint', r'肝吸蟲|腸吸蟲|吸蟲'),
    ('hemo', r'瘧|錐蟲|利什曼|血液與組織鞭毛'), ('coccidia', r'球蟲|孢子蟲|弓蟲'), ('flagellate', r'鞭毛|滴蟲|纖毛'),
    ('amoeba', r'阿米巴'), ('intro', r'概論|檢體|檢驗|糞便|宿主'),
]


def unit_of(q, species):
    if species:
        return SPECIES_BY_ID[species[0]]['unit']
    for u, pat in UNIT_RULES:
        if re.search(pat, q.get('section', '') + q['stem']): return u
    return None


questions = []
for kind in ('national', 'school', 'predicted'):
    prev = None
    for q in Q[kind]:
        prim, rel = tag_question(q)
        follow = bool(re.match(r'^[（(]?\s*[承呈續同接]上題', q['stem']))
        if follow and prev is not None:
            # a follow-up question is about the same parasite as the one it continues
            if not prim or (prev['species'] and set(prim) == set(MALARIA_IDS)):
                prim = list(prev['species'])
        uid = hashlib.md5((kind + q['id'] + q['stem']).encode()).hexdigest()[:10]
        item = {
            'id': f'{kind[0]}-{uid}', 'kind': kind, 'label': q['id'], 'source': q.get('source', ''), 'seen': q.get('seen', ''),
            'section': q.get('section', ''), 'term': q.get('term'), 'stem': q['stem'],
            'options': [{'key': o['key'], 'text': o['text'], 'explain': o.get('explain', '')} for o in q['options']],
            'answer': q['answer'], 'core': q.get('core', ''), 'explain': q.get('explain', ''), 'note': q.get('note', ''),
            'species': prim, 'related': rel,
        }
        if follow and prev is not None:
            item['context'] = prev['id']
        item['unit'] = unit_of(q, prim) or (prev['unit'] if follow and prev else None)
        if kind == 'national':
            item['ref'] = {'vol': q['volume'], 'num': q['ref']}
        questions.append(item)
        prev = item

# ------------------------------------------------------------------ cards & variants
cards = []
for c in Q['cards']:
    if '變題手法' in c['section']: continue
    sp_ids = find_species(c['front'] + ' ' + rt(c['back']))
    if not sp_ids: sp_ids = find_species(c['section'])
    cards.append({'id': c['id'], 'term': c['doc'], 'section': c['section'], 'front': c['front'], 'back': c['back'], 'why': c['why'],
                  'star': c['star'], 'species': sp_ids})
variants = []
for i, v in enumerate(Q['variants']):
    sp_ids = find_species(v['text']) or find_species(v['section'])
    variants.append({'id': f'var-{i + 1}', 'term': v['doc'], 'section': v['section'], 'text': v['text'], 'species': sp_ids})
tips = [c for c in Q['cards'] if '變題手法' in c['section']]

# ------------------------------------------------------------------ confusion pairs
pairs = []
for v, num in [('v1', '4.2'), ('v2', '6.2'), ('v3', '4.2'), ('v4', '5.2')]:
    s = SEC[(v, num)]
    for b in s['blocks']:
        if b['type'] != 'table': continue
        for row in b['rows'][1:]:
            if len(row) < 3: continue
            a, bb, diff = rt(row[0]), rt(row[1]), rt(row[2])
            pairs.append({'a': a, 'b': bb, 'diff': diff, 'aSpecies': find_species(a), 'bSpecies': find_species(bb), 'ref': src_ref(v, num)})

# ------------------------------------------------------------------ compare data
compare = {'eggs': EGG_SIZES, 'pairs': pairs, 'tips': [{'front': t['front'], 'back': t['back'], 'why': t['why']} for t in tips]}

# ------------------------------------------------------------------ counts per species
qcount = collections.Counter(sid for q in questions for sid in q['species'])
ccount = collections.Counter(sid for c in cards for sid in c['species'])
for si in species_index:
    si['questions'] = qcount.get(si['id'], 0)
    si['cards'] = ccount.get(si['id'], 0)

# ------------------------------------------------------------------ copy images
for f in sorted(used_images):
    shutil.copy2(f'{SRC}/img/{f}', f'{OUT}/img/{f}')

units = [{'id': u[0], 'title': u[1], 'week': u[2], 'term': u[3], 'slides': u[4], 'labSlides': u[5],
          'species': [s['id'] for s in SPECIES if s['unit'] == u[0]],
          'topics': [t[0] for t in TOPICS if t[2] == u[0]]} for u in UNITS]

index = {'version': hashlib.md5(json.dumps(species_index, ensure_ascii=False).encode()).hexdigest()[:8],
         'groups': GROUPS, 'units': units, 'species': species_index, 'topics': topic_index, 'sources': SOURCES,
         'volumes': VOL_TITLES,
         'counts': {'species': len(species_index), 'figures': len(used_images), 'questions': len(questions), 'cards': len(cards)}}
json.dump(index, open(f'{OUT}/index.json', 'w'), ensure_ascii=False)
json.dump({'questions': questions}, open(f'{OUT}/questions.json', 'w'), ensure_ascii=False)
json.dump({'cards': cards, 'variants': variants}, open(f'{OUT}/cards.json', 'w'), ensure_ascii=False)
json.dump(compare, open(f'{OUT}/compare.json', 'w'), ensure_ascii=False)
json.dump({'chunks': search_chunks}, open(f'{OUT}/search.json', 'w'), ensure_ascii=False)
json.dump(species_text, open(f'{SRC}/species_text.json', 'w'), ensure_ascii=False)

print('species', len(species_index), 'topics', len(topic_index), 'images', len(used_images), 'questions', len(questions), 'cards', len(cards), 'variants', len(variants), 'pairs', len(pairs), 'chunks', len(search_chunks))
untagged = [q['label'] for q in questions if not q['species']]
print('untagged questions', len(untagged), collections.Counter(q['kind'] for q in questions if not q['species']))
print('species without questions', [s['id'] for s in species_index if not s['questions']])
