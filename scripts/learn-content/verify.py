import json, re, sys
sys.path.insert(0, '.')
from registry import SPECIES
txt = json.load(open('out/species_text.json'))
Q = json.load(open('out/content/questions.json'))['questions']
C = json.load(open('out/content/cards.json'))['cards']
extra = {}
for q in Q:
    for s in q['species']:
        extra[s] = extra.get(s, '') + q['stem'] + ' '.join(o['text'] + o['explain'] for o in q['options']) + q['core'] + q['explain']
for c in C:
    for s in c['species']:
        extra[s] = extra.get(s, '') + c['front'] + ''.join(r['t'] for r in c['back'] + c['why'])
bad = 0
for s in SPECIES:
    if s['id'].startswith('p-') and s['id'] != 'p-knowlesi': continue
    hay = (txt.get(s['id'], '') + extra.get(s['id'], '')).lower().replace(' ', '')
    for k, v in s['quick'].items():
        terms = [t for t in re.split(r'[，、；：（）()／/,;＋+\s]|或|與|和|及|的|等', v) if len(t) >= 2]
        miss = [t for t in terms if t.lower().replace(' ', '') not in hay]
        if miss:
            bad += 1
            print(f"{s['id']:16} {k}: {miss}  ← {v}")
print('items with unmatched terms:', bad)
