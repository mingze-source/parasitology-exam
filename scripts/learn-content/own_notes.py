"""Shows the learning zone's text as 自編筆記, without the course files it was compiled from.

Run after build_content.py:  python3 scripts/learn-content/own_notes.py
Only text sources change. Photo sources (author, atlas, license) are left alone. Safe to run again.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'content' / 'learn'
OWN = '自編筆記'
SLIDES = r'(?:課堂|實驗|正課|課堂實驗)投影片'
PAGES = r'(?:\s*第\s*[\d–\-、 ]+頁)?'

RULES = [
    # Captions of slide photos the site no longer shows; only the search text still had them.
    (r'課堂實驗投影片照片（\s*\d+\s*頁）', '照片'),
    (rf'（來源[:：]\s*{SLIDES}[^）]*）', ''),
    # 依據：課堂投影片第 14 頁、實驗投影片、CDC DPDx -> 依據：CDC DPDx
    (rf'(?:專案講義|{SLIDES}\s*(?:Artifacts)?{PAGES})、(?=[^（）]*）)', ''),
    (rf'；依據：{SLIDES}{PAGES}）', '）'),
    (r'本筆記(?=繪製|重繪)', OWN),
    (r'課堂投影片：', ''),
    (r'（(?:實驗投影片|投影片原文|投影片第 ?\d+ ?頁|課堂資料|課堂)）', ''),
    (r'課堂投影片表格標', '本筆記的比較表標'),
    (r'\| 冊[一二三四](?=$|\n)', f'| {OWN}'),
    (r'（詳?見冊[一二三四](?: ?[\d.]+ ?節)?）', ''),
    (r'課堂比較表', '本筆記的比較表'),
    (r'課堂表格?(?=：| ?\d)', '本筆記'),
    (r'（課堂：', '（本筆記：'),
    (r'課堂用 ', '可用 '),
    (r'（如課堂介紹的', '（如'),
    (r'課堂把它和阿米巴一起看', '這裡把它和阿米巴一起看'),
    (r'數字以課堂為準', '數字以本筆記為準'),
    (r'不是課堂所述', '不是正確敘述'),
    (r'依課堂(?:講義|內容|答案?)', '依本筆記'),
    (r'課堂(?=說法|將|敘述|以)', '本筆記'),
]
RULES = [(re.compile(a), b) for a, b in RULES]
LEFT = re.compile(r'課堂|投影片|講義|冊[一二三四]')


def clean(value, key=''):
    if isinstance(value, dict):
        if key == 'volumes':
            return {k: OWN for k in value}
        return {k: clean(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [] if key in ('slides', 'labSlides') else [clean(v, key) for v in value]
    if not isinstance(value, str):
        return value
    if key == 'volTitle':
        return value if value == '本機圖庫' else OWN
    if re.fullmatch(r'冊[一二三四]', value):
        return OWN
    for rule, text in RULES:
        value = rule.sub(text, value)
    return value


def main():
    files = [ROOT / f'{n}.json' for n in ('index', 'questions', 'cards', 'compare', 'search')]
    files += sorted((ROOT / 'species').glob('*.json')) + sorted((ROOT / 'topics').glob('*.json'))
    for path in files:
        old = path.read_text(encoding='utf8')
        new = json.dumps(clean(json.loads(old)), ensure_ascii=False, separators=(',', ':'))
        if new != old.rstrip('\n'):
            path.write_text(new + old[len(old.rstrip('\n')):], encoding='utf8')
        for m in LEFT.finditer(new):
            print('left:', path.name, new[max(0, m.start() - 40):m.end() + 40])


main()
