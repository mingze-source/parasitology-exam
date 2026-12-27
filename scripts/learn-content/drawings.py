"""Puts the hand-drawn pictures of scripts/draw/morph.js under the headings they belong to.

fill_gaps.py calls add_drawings(); it replaces the pictures of an earlier run, so it is safe to run again.
drawings.json holds the size, scale bar and labels of every picture and is written by scripts/draw/make.sh.
Run on its own, this file prints the pictures that are used, for make.sh.
"""
import json
import re
from pathlib import Path

META = json.loads((Path(__file__).parent / 'drawings.json').read_text(encoding='utf8'))

AMOEBAE = {'e-coli': 'e-coli', 'e-hartmanni': 'e-hartmanni', 'endolimax-nana': 'endolimax', 'iodamoeba': 'iodamoeba'}
MALARIA = {'p-falciparum': 'pf', 'p-vivax': 'pv', 'p-ovale': 'po', 'p-malariae': 'pm'}
STAGES = [('環狀體', 'ring'), ('活動體', 'troph'), ('分裂體', 'schizont'), ('配子體', 'gam')]

# page -> [(start of the heading, picture)]
SINGLE = {
    'e-histolytica': [('活動體', 'e-histolytica-t'), ('囊體', 'e-histolytica-c')],
    **{page: [('活動體', f'{pic}-t'), ('囊體', f'{pic}-c')] for page, pic in AMOEBAE.items()},
    'blastocystis': [('空泡型', 'blastocystis')],
    'naegleria': [('三種型態', 'naegleria')],
    'acanthamoeba': [('營養體與囊體', 'acanthamoeba')],
    'balamuthia': [('巴氏阿米巴與', 'balamuthia')],
    'giardia': [('活動體', 'giardia-t'), ('囊體', 'giardia-c')],
    'chilomastix': [('唇形鞭毛蟲 活動體', 'chilomastix-t'), ('唇形鞭毛蟲 囊體', 'chilomastix-c')],
    'dientamoeba': [('雙核阿米巴 活動體', 'dientamoeba')],
    't-vaginalis': [('活動體', 't-vaginalis')],
    'trichomonads-np': [('人毛滴蟲 活動體', 'p-hominis')],
    'balantidium': [('活動體', 'balantidium-t'), ('囊體', 'balantidium-c')],
    'cystoisospora': [('卵囊', 'cystoisospora')],
    'cryptosporidium': [('卵囊', 'cryptosporidium')],
    'cyclospora': [('卵囊', 'cyclospora')],
    'toxoplasma': [('速殖子', 'toxoplasma')],
    'sarcocystis': [('肉孢子囊', 'sarcocystis')],
    'babesia': [('紅血球內形態', 'babesia')],
    'microsporidia': [('孢子', 'microsporidia')],
    't-brucei': [('錐鞭毛體', 't-brucei')],
    't-cruzi': [('錐鞭毛體', 't-cruzi'), ('無鞭毛體', 't-cruzi-amast')],
    'leishmania': [('無鞭毛體', 'leishmania')],
    **{page: [(zh, f'{pic}-{stage}') for zh, stage in STAGES] for page, pic in MALARIA.items()},
    'p-knowlesi': [('諾氏瘧原蟲 各期', 'pk-all')],
    'clonorchis': [('蟲卵', 'egg-clonorchis'), ('成蟲', 'clonorchis-adult')],
    'fasciola': [('槍狀肝吸蟲', 'egg-dicrocoelium'), ('蟲卵', 'egg-fasciola'), ('成蟲', 'fasciola-adult')],
    'fasciolopsis': [('蟲卵', 'egg-fasciolopsis'), ('成蟲', 'fasciolopsis-adult')],
    'heterophyids': [('成蟲與蟲卵', 'heterophyids')],
    'echinostoma': [('蟲卵與成蟲', 'egg-echinostoma')],
    'paragonimus': [('蟲卵', 'egg-paragonimus'), ('成蟲', 'paragonimus-adult')],
    'schistosoma': [('三種血吸蟲卵', 'egg-schisto'), ('成蟲', 'schisto-adult')],
    'diphyllobothrium': [('蟲卵', 'egg-diphyllo'), ('頭節與受孕節片', 'diphyllo-parts')],
    'taenia': [('帶絛蟲卵', 'egg-taenia'), ('頭節', 'taenia-scolex'), ('受孕節片', 'taenia-prog'), ('囊尾幼蟲', 'cysticercus')],
    'spirometra': [('裂頭蚴', 'sparganum')],
    'echinococcus': [('包蟲囊', 'hydatid')],
    'h-nana': [('蟲卵', 'egg-nana')],
    'h-diminuta': [('蟲卵', 'egg-diminuta')],
    'dipylidium': [('卵囊', 'egg-dipylidium'), ('節片', 'dipylidium-prog')],
    'enterobius': [('蟲卵', 'egg-enterobius'), ('成蟲', 'enterobius-adult')],
    'ascaris': [('受精卵', 'egg-ascaris-f'), ('未受精卵', 'egg-ascaris-u'), ('成蟲', 'ascaris-adult')],
    'hookworm': [('蟲卵', 'egg-hookworm'), ('桿狀與絲狀幼蟲', 'hook-larvae'), ('成蟲與口囊', 'hook-adult')],
    'trichostrongylus': [('蟲卵', 'egg-tricho')],
    'trichuris': [('蟲卵', 'egg-trichuris'), ('成蟲', 'trichuris-adult')],
    'strongyloides': [('桿狀幼蟲', 'strongy-rhab'), ('絲狀幼蟲', 'strongy-fila')],
    'c-philippinensis': [('蟲卵', 'egg-philippinensis')],
    'c-hepatica': [('肝組織中的蟲卵', 'c-hepatica')],
    'anisakis': [('第三期幼蟲', 'anisakis')],
    'trichinella': [('肌肉中被囊幼蟲', 'trichinella')],
    'toxocara': [('犬蛔蟲卵與幼蟲', 'toxocara')],
    'angiostrongylus': [('第三期幼蟲與成蟲', 'angiostrongylus')],
    'gnathostoma': [('第三期幼蟲', 'gnathostoma')],
    'dracunculus': [('成蟲', 'dracunculus')],
    **{page: [('微絲蟲', f'mf-{page}')] for page in ('wuchereria', 'brugia', 'loa', 'onchocerca', 'mansonella')},
    'dirofilaria': [('成蟲與微絲蟲', 'mf-dirofilaria')],
    'flies': [('概述', 'maggot')],
}
# Headings that would not say what the picture shows
NAMES = {
    'egg-dicrocoelium': '槍狀肝吸蟲 蟲卵', 'egg-echinostoma': '棘口吸蟲 蟲卵', 'angiostrongylus': '廣東住血線蟲 雌成蟲',
    'mf-dirofilaria': '犬心絲蟲 微絲蟲', 'maggot': '蠅蛆', 'metacercaria': '囊狀幼蟲（囊幼）', 'balamuthia': '巴氏阿米巴與雙核的 Sappinia',
    'heterophyids': '異形吸蟲與橫川吸蟲 成蟲', 't-cruzi-amast': '枯西氏錐蟲 無鞭毛體',
    'egg-taenia': '帶絛蟲 蟲卵', 'toxocara': '犬蛔蟲 蟲卵與幼蟲', 'egg-schisto': '三種血吸蟲的蟲卵', 'trichinella': '旋毛蟲 肌肉中的被囊幼蟲', 'naegleria': '福氏內格里阿米巴 三種型態',
    'dientamoeba': '雙核阿米巴 活動體', 'hydatid': '包生絛蟲 包蟲囊',
}

FORMS = ('錐蟲科的四種發育型', [
    ('form-amast', '無鞭毛體', '圓形或卵圓形，沒有游離鞭毛'),
    ('form-promast', '前鞭毛體', '動基體在前端，沒有波動膜'),
    ('form-epimast', '上鞭毛體', '動基體在核的前方，波動膜短'),
    ('form-trypomast', '錐鞭毛體', '動基體在核的後方，波動膜長'),
])
LARVAE = ('糞小桿線蟲和鉤蟲的幼蟲比較', [
    ('larva-sr', '糞小桿線蟲 桿狀幼蟲', '口腔短、生殖原基大'),
    ('larva-hr', '鉤蟲 桿狀幼蟲', '口腔長、生殖原基小'),
    ('larva-sf', '糞小桿線蟲 絲狀幼蟲', '尾端分叉、沒有鞘'),
    ('larva-hf', '鉤蟲 絲狀幼蟲', '尾端尖、有鞘'),
])
TAILS = ('微絲蟲看尾端和鞘', [
    ('tail-wuchereria', '班氏絲蟲', '有鞘；尾尖沒有核'),
    ('tail-brugia', '馬來絲蟲', '有鞘；尾端有 2 個分離的核'),
    ('tail-loa', '羅阿絲蟲', '有鞘；核連續排到尾尖'),
    ('tail-onchocerca', '蟠尾絲蟲', '沒有鞘；尾尖沒有核（在皮膚切片找）'),
    ('tail-perstans', '常現曼森絲蟲', '沒有鞘；尾端鈍圓，核排到尾端'),
    ('tail-ozzardi', '奧氏曼森絲蟲', '沒有鞘；尾尖彎鉤，沒有核'),
])
NORMAL = '（旁邊空白的是正常紅血球，用來比大小）'
BLOOD = [
    ('惡性瘧原蟲', 'pf', ['環纖細、雙染色質點，常多重感染', '茅氏裂縫，色素早聚成一團', '8–24 個分裂小體', '新月形，核與色素在中央']),
    ('間日瘧原蟲' + NORMAL, 'pv', ['環粗大，紅血球脹大', '阿米巴狀，有許氏點', '12–24 個分裂小體', '圓而大，幾乎填滿紅血球']),
    ('卵圓瘧原蟲' + NORMAL, 'po', ['環較粗，許氏點早現', '紅血球卵圓、邊緣鋸齒狀', '6–12 個分裂小體，紅血球卵圓', '圓形，比間日瘧小']),
    ('三日瘧原蟲' + NORMAL, 'pm', ['環粗而緊密，沒有點彩', '帶狀體橫跨紅血球', '6–12 個，排成菊花狀', '圓形，填滿變小的紅血球']),
]
# heading (on every page that has it, or only on the named page) -> pictures
GROUPS = [
    (None, '錐蟲科的四種發育型', [FORMS]),
    ('t-tryp', '4.1 錐蟲科的四種發育型', [FORMS]),
    (None, '吸蟲總論', [('尾動幼蟲的尾部', [
        ('cercaria-one', '一般吸蟲', '尾部不分叉'),
        ('cercaria-fork', '血吸蟲', '尾部分叉，直接鑽皮感染'),
    ]), 'metacercaria']),
    (None, '絛蟲總論', [('絛蟲卵比較（未按同一比例）', [
        ('egg-taenia', '帶絛蟲', '30–35 µm；厚胚膜有放射狀條紋'),
        ('egg-nana', '短小包膜絛蟲', '30–47 µm；內膜兩極伸出極絲'),
        ('egg-diminuta', '縮小包膜絛蟲', '70–85 µm；沒有極絲'),
        ('egg-diphyllo', '廣節裂頭絛蟲', '58–76 µm；有卵蓋、未發育'),
    ]), ('頭節比較', [
        ('scolex-solium', '有鉤絛蟲', '4 個吸盤，加額嘴與兩圈小鉤'),
        ('scolex-saginata', '無鉤絛蟲', '只有 4 個吸盤，沒有小鉤'),
        ('scolex-diphyllo', '廣節裂頭絛蟲', '湯匙形，背腹各一條吸溝'),
        ('scolex-nana', '短小包膜絛蟲', '4 個吸盤，額嘴有一圈小鉤'),
        ('scolex-dipylidium', '犬複殖器絛蟲', '4 個吸盤，額嘴有多圈小鉤'),
    ]), ('受孕節片比較', [
        ('prog-saginata', '無鉤絛蟲', '子宮主側枝多於 13'),
        ('prog-solium', '有鉤絛蟲', '子宮主側枝少於 13'),
        ('prog-diphyllo', '廣節裂頭絛蟲', '寬大於長，中央有玫瑰花形子宮'),
        ('prog-dipylidium', '犬複殖器絛蟲', '兩側各有 1 個生殖孔'),
    ])]),
    (None, '線蟲總論', [('常見腸道線蟲卵比較（未按同一比例）', [
        ('egg-enterobius', '蟯蟲', '50–60 µm；一側扁平，內含幼蟲'),
        ('egg-hookworm', '鉤蟲', '56–75 µm；殼薄，4–8 細胞'),
        ('egg-tricho', '東方毛線蟲', '75–95 µm；較長，一端較尖'),
        ('egg-trichuris', '鞭蟲', '50–55 µm；腰鼓形，兩端有卵塞'),
        ('egg-ascaris-f', '蛔蟲（受精卵）', '約 60 × 40 µm；凹凸的蛋白膜'),
    ]), ('成蟲看口部和外形', [
        ('mouth-ascaris', '蛔蟲', '3 片唇'),
        ('mouth-duodenale', '十二指腸鉤蟲', '2 對鉤齒'),
        ('mouth-americanus', '美洲鉤蟲', '1 對切板'),
        ('head-enterobius', '蟯蟲', '有頭翼與食道球'),
        ('worm-trichuris', '鞭蟲', '前細後粗，像鞭子'),
    ])]),
    ('ascaris', '蟲卵四型', [('蛔蟲卵的四種樣子', [
        ('egg-ascaris-f', '受精卵', '凹凸的蛋白膜、單一卵細胞'),
        ('egg-ascaris-u', '未受精卵', '細長，充滿折光顆粒'),
        ('egg-ascaris-d', '去皮卵', '沒有蛋白膜，殼光滑無色'),
        ('egg-ascaris-l', '含胚卵', '內含幼蟲'),
    ])]),
    ('hookworm', '桿狀與絲狀幼蟲', [LARVAE]),
    ('strongyloides', '和鉤蟲幼蟲怎麼分', [LARVAE]),
    ('c-hepatica', '肝組織中的蟲卵', [('容易混淆的線蟲卵（未按同一比例）', [
        ('egg-hepatica', '肝毛細線蟲', '卵殼有放射紋，只在肝組織中'),
        ('egg-philippinensis', '菲律賓毛細線蟲', '36–45 µm；花生狀，卵塞扁平'),
        ('egg-trichuris', '鞭蟲', '50–55 µm；腰鼓形，卵塞突出'),
        ('egg-tricho', '東方毛線蟲', '75–95 µm；較長，一端較尖'),
    ])]),
    ('brugia', '概述', [TAILS]),
    ('wuchereria', '概述', [TAILS]),
    (None, '分類與基本構造', [('常見的醫學節肢動物', [
        ('louse', '頭蝨／體蝨', '昆蟲：3 對腳，身體分頭、胸、腹'),
        ('pubic-louse', '陰蝨', '昆蟲：寬短，像螃蟹'),
        ('flea', '蚤', '昆蟲：左右扁平、善跳'),
        ('tick', '硬蜱', '蜱蟎：4 對腳，有背板'),
        ('soft-tick', '軟蜱', '蜱蟎：沒有背板，口器在腹面'),
    ])]),
    ('mosquito', '概述', [('瘧蚊和家蚊亞科怎麼分', [
        ('larva-anopheles', '瘧蚊 幼蟲', '沒有呼吸管，身體與水面平行'),
        ('larva-culicine', '家蚊、斑蚊 幼蟲', '有呼吸管，與水面成角度'),
        ('rest-anopheles', '瘧蚊 停棲', '頭低尾翹，與停棲面成 45° 角'),
        ('rest-culicine', '家蚊、斑蚊 停棲', '身體與停棲面平行'),
    ])]),
    ('flea', '概述', [('用頰櫛分辨蚤', [
        ('flea-comb', '狗蚤、貓蚤', '頭部下緣有頰櫛'),
        ('flea-bare', '印度鼠蚤', '沒有頰櫛'),
    ])]),
    ('lice', '概述', [('蝨與蝨卵', [
        ('louse', '頭蝨／體蝨', '身體細長'),
        ('pubic-louse', '陰蝨', '寬短像螃蟹，後兩對腳有大爪'),
        ('nits', '蟣（蝨卵）', '黏在毛髮上'),
    ])]),
    ('tick', '概述', [('硬蜱和軟蜱', [
        ('tick', '硬蜱', '假頭在前端，背面看得到；有背板'),
        ('soft-tick', '軟蜱', '口器在腹面，背面看不到；沒有背板'),
    ])]),
    ('mite', '概述', [('三種醫學上重要的蟎', [
        ('mite-scabies', '疥蟎', '身體圓、腳短'),
        ('mite-chigger', '恙蟎 幼蟲', '只有 3 對腳，全身有毛'),
        ('mite-demodex', '毛囊蟎', '身體細長，4 對短腳都在前段'),
    ])]),
    ('t-malaria', '5.5 四種人類瘧原蟲血片鑑別', [(title, [
        (f'{pic}-{stage}', name, text) for (name, stage), text in zip(STAGES, texts)]) for title, pic, texts in BLOOD]),
    ('t-artifacts', '3.3 血液中的雜質', [('容易和瘧原蟲混淆的構造', [
        ('art-ring', '瘧原蟲環狀體（對照）', '藍色細胞質環加紅色染色質點，在紅血球內'),
        ('art-hj', 'Howell-Jolly 小體', '單一深紫圓點，沒有細胞質環'),
        ('art-platelet', '血小板疊在紅血球上', '淡紫色、內有細顆粒，邊緣常超出紅血球'),
        ('art-nrbc', '有核紅血球', '圓形深染核、邊緣平滑，沒有色素和分裂小體'),
        ('art-stain', '染料沉澱', '針狀、團簇，大小不一，在細胞外'),
    ])]),
    ('t-artifacts', '3.4 糞便中的雜質', [('糞便裡常見的雜質', [
        ('art-yeast', '酵母菌', '卵圓、大小不一、會出芽；沒有軸柱，不抗酸'),
        ('art-pollen', '花粉粒', '外殼的刺較尖、較規則；裡面沒有胚細胞或幼蟲'),
        ('art-plantcell', '植物細胞', '30–100 µm，細胞壁厚；裡面沒有六鉤幼蟲'),
        ('art-planthair', '植物毛', '中空管狀，一端斷裂、一端尖；沒有食道和生殖原基'),
        ('art-cl', 'Charcot-Leyden 結晶', '無色、兩端尖的細長菱形；嗜酸性球崩解產物'),
        ('art-fat', '脂肪球', '圓、大小不一、折光強；Sudan III 染成紅色'),
        ('art-starch', '澱粉粒', '碘液染成藍黑色，有同心圓紋；沒有核'),
        ('art-epith', '上皮細胞', '外形規則多角、核大；沒有偽足'),
    ])]),
]


def picture(pic, title):
    m = META[pic]
    return {'type': 'drawing', 'pic': pic, 'title': title, 'w': m['w'], 'h': m['h'], 'bar': m.get('bar'), 'labels': m['labels'], 'notes': m['notes']}


def group(title, items):
    return {'type': 'drawings', 'title': title, 'items': [
        {'pic': p, 'w': META[p]['w'], 'h': META[p]['h'], 'name': name, 'text': text} for p, name, text in items]}


def name_of(doc, part, pic):
    heading = re.sub(r'（[^）]*）', '', part['title']).strip()
    return NAMES.get(pic) or (heading if ' ' in heading else f"{doc['zh'].split('（')[0]} {heading}")


def put(part, new, single):
    """A labelled picture goes above the card with its key points, a comparison above the table or below the card."""
    kinds = ('callout',) if single else ('table',)
    at = next((i for i, b in enumerate(part['blocks']) if b['type'] in kinds), len(part['blocks']))
    part['blocks'][at:at] = new


def add_drawings(docs, topics):
    pages = {**docs, **topics}
    for doc in pages.values():
        for p in doc['parts']:
            p['blocks'] = [b for b in p['blocks'] if b['type'] not in ('drawing', 'drawings')]
    missing = []
    for page, rows in SINGLE.items():
        for start, pic in rows:
            part = next((p for p in pages[page]['parts'] if p['title'].startswith(start)), None)
            if part:
                put(part, [picture(pic, name_of(pages[page], part, pic))], single=True)
            else:
                missing.append((page, start))
    for page, start, sets in GROUPS:
        parts = [p for d in ([pages[page]] if page else pages.values()) for p in d['parts'] if p['title'].startswith(start)]
        if not parts:
            missing.append((page, start))
        for p in parts:
            put(p, [picture(s, NAMES[s]) if isinstance(s, str) else group(*s) for s in sets], single=False)
    if missing:
        print('no heading for these pictures:', missing)


def used():
    pics = {pic for rows in SINGLE.values() for _, pic in rows}
    for _, _, sets in GROUPS:
        for s in sets:
            pics |= {s} if isinstance(s, str) else {i[0] for i in s[1]}
    return sorted(pics)


if __name__ == '__main__':
    print(*(f'morph-{p}' for p in used()))
