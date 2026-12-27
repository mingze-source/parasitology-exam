"""Corrections found when the site was checked against the notes, the past papers and the literature.

Run last:  python3 scripts/learn-content/corrections.py
- FIXES: wrong or misleading wording, one entry per string. Safe to run again.
- predicted_options.json: options of the 196 predicted questions, with an explanation for each and
  the right answers spread evenly over A-D. Edit an option or its explanation there.
Terms: 復發 = relapse (from hypnozoites, 隱子); 再發作 = recrudescence (from parasites left in the blood).
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'content' / 'learn'

# (file, id of the card / question / variant, wrong, right)
FIXES = [
    ('cards', 'mid-C36', '感染劑量 <10 個卵囊', '感染劑量低（<30 個卵囊）'),
    ('cards', 'mid-C45', 'relapse（再發）', '復發（relapse）'),
    ('cards', 'mid-C45', '休眠子', '隱子'),
    ('cards', 'mid-C45', '；recrudescence（再燃）＝', '；再發作（recrudescence）＝'),
    ('cards', 'var-34', '休眠子', '隱子'),
    ('cards', 'final-C7', '荸荳', '荸薺'),
    ('cards', 'final-C13', '維生素 B 缺乏、惡12性貧血', '維生素 B12 缺乏、惡性貧血'),
    ('cards', 'final-C13', '大量吸收 B → 巨母紅血球性貧血。校內考古題 5 年都考。12', '大量吸收 B12 → 巨母紅血球性貧血。'),
    ('cards', 'final-C18', '亞洲牛肉絛蟲', '亞洲絛蟲'),
    ('cards', 'var-71', '亞洲牛肉絛蟲', '亞洲絛蟲'),
    ('cards', 'final-C21', '（豬 7–13 對、牛 15–30 對）', '（數主幹單側：豬 7–13 支、牛 15–20 支）'),
    ('cards', 'final-C21', '側枝約 20 →', '單側約 20 支 →'),
    ('cards', 'final-C43', '幼蟲在皮下移行', '幼蟲穿不過基底膜，只在表皮內移行'),
    ('cards', 'final-C59', 'Giemsa 常染不出鞘膜；', 'Giemsa 常染不出班氏、羅阿絲蟲的鞘膜，馬來絲蟲的鞘膜則會染成粉紅色；'),
    ('questions', 's-d3ea3fe53c', 'relapse（再發）來自肝內休眠子（hypnozoite）', '復發（relapse）來自肝內隱子（hypnozoite）'),
    ('questions', 's-d3ea3fe53c', '沒有休眠子，只會因血中殘存蟲體而 recrudescence（再燃）', '沒有隱子，只會因血中殘存蟲體而再發作（recrudescence）'),
    ('questions', 's-d3ea3fe53c', '手寫 B、D 是「再燃」的答案，兩個英文字要分清楚。', '題目的中文寫「再發作」，但考的是 relapse，本站稱「復發」。B、D 是 recrudescence（再發作）的答案，兩個英文字要分清楚。'),
    ('questions', 's-a1d51be468', 'recrudescence（再燃）＝', '再發作（recrudescence）＝'),
    ('questions', 's-a1d51be468', '是休眠子造成的 relapse', '是隱子造成的復發（relapse）'),
    ('questions', 's-67f8ce6cfa', '肝內休眠子', '肝內隱子'),
    ('questions', 's-c556af792b', '孕節子宮側枝 15–30 對（約 20）→牛肉絛蟲；豬肉絛蟲 7–13 對。', '數孕節子宮主幹單側的分支：15–20 支→牛肉絛蟲；7–13 支→豬肉絛蟲。'),
    ('questions', 's-6e3c685d71', '亞洲牛肉絛蟲', '亞洲絛蟲'),
    ('questions', 'p-5f11387da8', '豬 7–13 對、牛 15–30 對。', '數主幹單側的分支：豬 7–13 支、牛 15–20 支。'),
    ('questions', 'p-a51f40c452', 'relapse（再發）', '復發（relapse）'),
    ('questions', 'p-a51f40c452', '兩者有肝內休眠子', '兩者有肝內隱子'),
    ('questions', 'p-071df1368d', '肝內休眠子', '肝內隱子'),
    ('questions', 'p-fd05fb477f', '下列原蟲何者', '下列何者（傳統上都歸為原蟲）'),
    ('questions', 'p-5fb436043e', '；校內考古題 7 年都考。', '。'),
    ('questions', 'p-c0256f2878', '蟯蟲沒有病媒（校內 111–113 連考）。', '蟯蟲沒有病媒，靠手口、吸入塵埃中的蟲卵和逆行性感染傳播。'),
    ('questions', 'p-43c9e3285b', '校內 109 年問答題。', 'Mebendazole 很少被腸道吸收，大多留在腸腔，直接接觸腸內的蛔蟲；它和蟲體的微管蛋白結合，使蟲體無法攝取葡萄糖而死亡。'),
    ('cards', 'mid-C1', '。校內考古題連考 7 年。', '。'),
    ('cards', 'mid-C25', '校內考古題的錯誤選項固定是', '常見的錯誤選項是'),
    ('cards', 'mid-C48', '（校內考古題的固定錯誤選項）', '（常見的錯誤選項）'),
    ('cards', 'final-C5', '校內考古題 110–112 連考 Halzoun；', ''),
    ('cards', 'final-C8', '；校內 112、113 連考複選全對。', '。'),
    ('cards', 'final-C9', '；校內 109–113 每年都考「哪種吸蟲有腸道外症狀」。', '；常問「哪種吸蟲有腸道外症狀」。'),
    ('cards', 'final-C21', '校內 113 題：單側約 20 支', '單側約 20 支'),
    ('cards', 'final-C30', '校內 112 題；', ''),
    ('cards', 'var-1', '（113、114 校內題）', ''),
]

# National questions whose explanation of a wrong option said too little: {id: {option: explanation}}
NATIONAL = {
    'n-fe0346b5e8': {'A': '蜱不是犬複殖器絛蟲的中間宿主；它的擬囊尾蚴在跳蚤（和犬蝨）體內發育。', 'B': '蚊子不是犬複殖器絛蟲的中間宿主；它的擬囊尾蚴在跳蚤（和犬蝨）體內發育。', 'D': '蟲卵在土壤裡不會變成感染期，一定要先被跳蚤幼蟲吃下。'},
    'n-ba51e24d75': {'A': '漏了③：三種的卵囊都具抗酸性，都能用這種染色提升辨識。', 'B': '漏了②：三種的卵囊都具抗酸性，都能用這種染色提升辨識。', 'C': '漏了①：三種的卵囊都具抗酸性，都能用這種染色提升辨識。'},
    'n-0d227a3737': {'D': '溫氏徵候是頸後淋巴結腫大，和肺部發炎無關。'},
    'n-362181aec1': {'B': '巴西利什曼原蟲侵犯皮膚和口鼻咽的黏膜，不侵犯胃。', 'C': '巴西利什曼原蟲侵犯皮膚和口鼻咽的黏膜，不侵犯結腸。', 'D': '巴西利什曼原蟲侵犯皮膚和口鼻咽的黏膜，不在肛門造成潰瘍。'},
    'n-5f9d58570c': {'A': '蛔蟲卵被膽汁染成金褐色，這是會看到的情形，所以不是答案。'},
    'n-c2ad86da93': {'B': '沙鼠不是微小巴貝西亞原蟲動物接種的常規選擇，最常用的是對它很敏感的倉鼠。', 'C': '天竺鼠不是微小巴貝西亞原蟲動物接種的常規選擇，最常用的是對它很敏感的倉鼠。'},
    'n-8d9788c2fc': {'A': '衛氏肺吸蟲不寄生在泌尿道，蟲卵不會由尿液排出。', 'C': '童蟲移行時會經過腹腔，但檢驗上很少在腹水裡找到蟲卵。', 'D': '衛氏肺吸蟲不侵犯關節，關節液裡找不到蟲卵。'},
    'n-06f6631adf': {'D': '伊紅是用來做濕抹片背景染色、看營養體是否存活，不能把卵囊內的胞子母細胞染清楚。'},
    'n-8cf5c52046': {'D': '蜱傳播的是巴貝氏原蟲等；麥地那線蟲是喝下含有劍水蚤的生水而感染。'},
    'n-623154f460': {'B': '嗜鹼性白血球在寄生蟲感染只會輕微變化，不是主要增加的細胞。', 'C': '嗜中性白血球顯著增多主要見於細菌感染。', 'D': '單核白血球增多見於結核、瘧疾等，不是幼蟲移行症的特徵。'},
    'n-99177a7363': {'C': '血吸蟲卵要先到水中孵化、進入螺體發育，人體內不會自體感染。', 'D': '無鉤絛蟲的卵要由牛吃下才會發育，人吃到卵不會感染；會自體感染的是有鉤（豬肉）絛蟲。'},
    'n-fe1171f88f': {'A': '這是正確的做法，所以不是答案：營養體離體後很快崩解，檢體要儘速送檢。', 'C': '這是正確的做法，所以不是答案：尿液會破壞原蟲的營養體。'},
    'n-eba5b8d782': {'D': '蛔蟲成蟲在小腸，蟲卵隨糞便排出，尿液裡找不到。'},
    'n-e8a6c04afc': {'D': 'MIF 是用來上色的，核會染成紅色，不會保持無色。', 'B': 'MIF 含硫柳汞、碘和伊紅，蟲體核呈紅色，不會染成綠色；綠色背景是三色染色（trichrome）的特徵。'},
    'n-c65f969e4d': {'C': '液態糞便裡多半是營養體，離體後很快崩解，放 3 小時已經看不到完整的蟲體。'},
    'n-b87b2ce6c3': {'C': '②不對，腦脊髓液增加的是嗜中性白血球，不是嗜酸性白血球；而且漏了①，濕抹片可以看到活動的滋養體。', 'D': '②不對，福氏內格里阿米巴造成化膿性腦膜腦炎，增加的是嗜中性白血球，不是嗜酸性白血球。'},
    'n-356fb8b9f5': {'D': '人體滴蟲有軸柱，貫穿蟲體並從後端伸出，這是滴蟲的共同特徵。'},
    'n-d3b9f85b5f': {'B': '①不對，嗜碘阿米巴有囊體期，靠成熟囊體經口傳染，不是靠營養體。'},
    'n-1eb9eed9fb': {'B': '大腸纖毛蟲以胞口攝食細菌和碎屑，細胞質裡有許多食泡，容易看到。'},
    'n-5569093454': {'C': '改良型抗酸性染色只有紅色（抗酸的卵囊）和藍或綠色（背景），不會呈黃色。'},
    'n-0170f5d9ad': {'C': '③不對，弓蟲感染多半無症狀或像感冒、淋巴結腫大，不以腹瀉表現；而且漏了①隱孢子蟲。', 'D': '③不對，弓蟲寄生在組織的有核細胞內，不是旅行者腹瀉的病原。'},
    'n-f8af3debc6': {'B': '錐蟲寄生在血液、淋巴和腦脊髓液，不會出現在痰裡。', 'C': '錐蟲寄生在血液、淋巴和腦脊髓液，不會由尿液排出。'},
    'n-f4d00ca8ee': {'D': '弓蟲多由吃進卵囊或組織囊體感染，不在皮膚入侵處形成腫塊。'},
    'n-333d064383': {'B': '①不對，槍狀肝吸蟲卵較大（約 38–45 µm）、深褐色，和另外兩種約 30 µm 的小型卵分得出來。', 'C': '①不對，槍狀肝吸蟲卵較大、深褐色，容易區分；難分的是中華肝吸蟲和橫川吸蟲的卵。'},
    'n-004c977c80': {'B': '痰液用來找肺吸蟲卵；埃及血吸蟲寄生在膀胱靜脈叢，蟲卵隨尿液排出。', 'D': '成蟲在靜脈叢內，但診斷靠找蟲卵，蟲卵穿過膀胱壁進入尿液，不在周邊血液裡找。'},
    'n-02646a9094': {'A': '缺葉酸也會造成巨母紅血球性貧血，但廣節裂頭絛蟲搶走的是維生素 B12。', 'B': '缺鐵性貧血是鉤蟲長期吸血造成的，廣節裂頭絛蟲不吸血。', 'C': '錳和這種貧血無關；廣節裂頭絛蟲在小腸大量吸收的是維生素 B12。'},
    'n-e7e95a2a2c': {'C': '③不對，幼裂頭絛蟲會移行到腦和脊髓，造成腦裂頭蚴病；而且漏了①蛙肉敷眼。', 'D': '③不對，幼裂頭絛蟲會移行到腦和脊髓，造成癲癇或局部神經症狀。'},
    'n-e115226af0': {'B': '生菜沙拉常帶的是蛔蟲卵、鞭蟲卵；美洲鉤蟲靠土壤裡的絲狀幼蟲鑽入皮膚感染。', 'C': '吃未熟肉類感染的是帶絛蟲、旋毛蟲；美洲鉤蟲不經肉類傳染。'},
    'n-0e2038dd6d': {'D': '東方毛線蟲寄生在小腸，蟲卵隨糞便排出，雌蟲不會到肛門周圍產卵，所以不會夜間肛門癢。', 'C': '鞭蟲寄生在盲腸和大腸，在腸內產卵隨糞便排出，不會在夜間爬到肛門產卵；嚴重時是腹瀉和脫肛。'},
    'n-87776ef902': {'D': '廣東住血線蟲的幼蟲移行到腦和腦膜，不停留在皮下組織。', 'C': '廣東住血線蟲的幼蟲跑到腦和腦膜，尿液裡找不到。'},
    'n-972e93065e': {'C': '②不對，微絲蟲被困在肺部並遭免疫清除，末梢血液通常找不到；而且漏了①夜間咳嗽。', 'D': '②不對，微絲蟲被困在肺部並遭免疫清除，末梢血液通常找不到。'},
    'n-4d747ffa3d': {'A': '幼蟲在腸道穿過腸壁進入體腔，但雌蟲成熟後移行到皮下，在腳部或小腿皮膚造成潰瘍並釋出幼蟲。'},
    'n-07a0e9456a': {'B': '③不對，保蟲宿主是豬、鼠和野生肉食動物，人不會再把蟲傳下去；而且漏了②，成蟲就在人的小腸。', 'C': '③不對，人不是保蟲宿主；而且漏了①，幼蟲在人的橫紋肌形成囊包。', 'D': '③不對，能維持傳播的是豬、鼠和野生肉食動物，人是死巷宿主，不是保蟲宿主。'},
    'n-76efb5d0f5': {'D': '蟠尾絲蟲的微絲蟲在皮膚和眼睛，不會進入腸道，糞便裡找不到；要做皮膚切片（skin snip）。'},
}

# The school's own past exam questions were taken off the site on 2026-12-24 at the owner's request.
# Set to True and rebuild to bring them back (the last built copy is in commit 78406ca).
SCHOOL_QUESTIONS = False

# The answer key did not match the explanation: malariae (D) and falciparum (C) recrudesce, ovale does not
ANSWERS = {'s-a1d51be468': (['C', 'D'], ['p-malariae', 'p-falciparum'], ['p-vivax', 'p-ovale'])}
# 考選部 gave everyone the mark: any choice counts as right
FREE = {'n-06d0690b9d'}


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def replace(node, old, new):
    """Replaces in every string below node; returns (new node, was the old or the new wording there)."""
    if isinstance(node, str):
        if new in node and (old not in node or old in new):
            return node, True
        return node.replace(old, new), old in node
    if isinstance(node, list):
        pairs = [replace(x, old, new) for x in node]
        return [p[0] for p in pairs], any(p[1] for p in pairs)
    if isinstance(node, dict):
        pairs = {k: replace(v, old, new) for k, v in node.items()}
        return {k: p[0] for k, p in pairs.items()}, any(p[1] for p in pairs.values())
    return node, False


def main():
    cards, questions = load(ROOT / 'cards.json'), load(ROOT / 'questions.json')
    lists = {'cards': [cards['cards'], cards['variants']], 'questions': [questions['questions']]}
    for file, item_id, old, new in FIXES:
        for items in lists[file]:
            for i, item in enumerate(items):
                if item['id'] == item_id:
                    items[i], found = replace(item, old, new)
                    assert found, f'{item_id}: 「{old}」 not found'

    options = load(HERE / 'predicted_options.json')
    if not SCHOOL_QUESTIONS:
        questions['questions'] = [q for q in questions['questions'] if q['kind'] != 'school']
    for q in questions['questions']:
        for o in q['options']:
            if o['key'] in NATIONAL.get(q['id'], {}):
                o['explain'] = '錯誤：' + NATIONAL[q['id']][o['key']]
        if q['id'] in ANSWERS:
            q['answer'], q['species'], q['related'] = ANSWERS[q['id']]
        if q['id'] in FREE:
            q['free'] = True
        if q['kind'] == 'predicted':
            new = options[q['id']]
            q['options'] = [{'key': k, 'text': t, 'explain': e} for k, (t, e) in zip('ABCD', new['options'])]
            q['answer'] = [new['answer']]
    questions['questions'] = json.loads(re.sub(r'\bS(chistosoma|\.) japonica\b', r'S\1 japonicum', json.dumps(questions['questions'], ensure_ascii=False)))
    save(ROOT / 'cards.json', cards)
    save(ROOT / 'questions.json', questions)

    index = load(ROOT / 'index.json')
    index['counts']['questions'] = len(questions['questions'])
    for sp in index['species']:
        sp['questions'] = sum(sp['id'] in q['species'] for q in questions['questions'])
    save(ROOT / 'index.json', index)

    # Schistosoma is neuter: japonicum. "spp" is an abbreviation and takes a full stop.
    for path in [ROOT / 'index.json', ROOT / 'search.json', *sorted((ROOT / 'species').glob('*.json')), *sorted((ROOT / 'topics').glob('*.json'))]:
        text = path.read_text(encoding='utf-8')
        fixed = re.sub(r'"S(?:chistosoma|\.) japonica",|,"S(?:chistosoma|\.) japonica"(?=\])', '', text)
        fixed = fixed.replace('腊腸', '臘腸')
        fixed = re.sub(r'\b(Echinostoma|Babesia) spp(?![.\w])', r'\1 spp.', fixed)
        if fixed != text:
            json.loads(fixed)
            path.write_text(fixed, encoding='utf-8')


if __name__ == '__main__':
    main()
