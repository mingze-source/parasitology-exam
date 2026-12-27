# -*- coding: utf-8 -*-
"""Hand-checked data for the learning zone.

MALARIA_COLS : which column of the notes' comparison tables (冊二 5.2 / 5.5) belongs to which species.
               The 速覽 card of each Plasmodium species is read straight from those tables.
LIFECYCLES   : interactive life-cycle diagrams (pilot: Plasmodium), wording from 冊二 5.2–5.4.
EGG_SIZES    : sizes for the egg / cyst ruler, copied from the notes' 重要數字統整 and 吸蟲卵比較 tables.
HOTSPOTS     : feature markers on photo tiles (normalised x, y in the photo; r = click radius for the quiz).
"""

MALARIA_COLS = {
    'p-falciparum': ('惡性瘧', 'P. f.'),
    'p-vivax': ('間日瘧', 'P. v.'),
    'p-ovale': ('卵圓瘧', 'P. o.'),
    'p-malariae': ('三日瘧', 'P. m.'),
}
MALARIA = {}  # filled by build_content from the tables

LIFECYCLES = {
    'plasmodium': {
        'title': '瘧原蟲生活史（互動版）',
        'ref': {'vol': 'v2', 'num': '5.2'},
        'zones': [
            {'id': 'mosquito', 'label': '瘧蚊體內（終宿主・有性生殖：孢子生殖）'},
            {'id': 'liver', 'label': '人體肝臟（紅血球外期・裂體生殖）'},
            {'id': 'blood', 'label': '人體紅血球（紅血球期・裂體生殖）'},
        ],
        'nodes': [
            {'id': 'sporozoite', 'zone': 'mosquito', 'label': '子孢子（唾液腺）', 'flags': ['infective'],
             'text': '雌瘧蚊叮咬時把唾液腺中的子孢子注入人體——這是感染期。血片中看不到子孢子。'},
            {'id': 'hepatocyte', 'zone': 'liver', 'label': '子孢子進入肝細胞', 'flags': [],
             'text': '子孢子 30 分鐘內進入肝細胞⭐。'},
            {'id': 'liver-schizont', 'zone': 'liver', 'label': '肝分裂體', 'flags': [],
             'text': '在肝細胞內裂體生殖成肝分裂體，釋出數千個分裂小體入血。肝期在血片中看不到。'},
            {'id': 'hypnozoite', 'zone': 'liver', 'label': '隱子（hypnozoite）', 'flags': ['relapse'],
             'text': '間日瘧與卵圓瘧部分子孢子變成休眠的隱子，日後活化造成復發（relapse）；需用 primaquine 根治（使用前驗 G6PD）。',
             'only': ['p-vivax', 'p-ovale']},
            {'id': 'merozoite', 'zone': 'blood', 'label': '分裂小體侵入紅血球', 'flags': [],
             'text': '分裂小體侵入紅血球，開始紅血球期。'},
            {'id': 'ring', 'zone': 'blood', 'label': '環狀體', 'flags': ['diagnostic'],
             'text': '血片可見的第一個時期。惡性瘧：纖細小環、雙染色質點、貼邊、多重感染。'},
            {'id': 'trophozoite', 'zone': 'blood', 'label': '活動體', 'flags': ['diagnostic'],
             'text': '間日瘧阿米巴狀；三日瘧帶狀、籃狀；惡性瘧周邊血少見。'},
            {'id': 'schizont', 'zone': 'blood', 'label': '分裂體', 'flags': ['diagnostic'],
             'text': '成熟分裂體：間日 12–24、卵圓與三日 6–12（三日瘧菊花狀）、惡性 8–24（周邊血罕見）。'},
            {'id': 'rupture', 'zone': 'blood', 'label': '紅血球破裂', 'flags': ['pathology'],
             'text': '紅血球破裂釋出分裂小體，引發發燒（發冷期→發熱期→發汗期）、溶血性貧血；分裂小體再侵入新的紅血球，週而復始。'},
            {'id': 'gametocyte', 'zone': 'blood', 'label': '雌雄配子體', 'flags': ['diagnostic'],
             'text': '部分蟲體分化為雌雄配子體。惡性瘧為新月形（香蕉形），其他三種為圓形。'},
            {'id': 'exflagellation', 'zone': 'mosquito', 'label': '鞭毛化、受精成合子', 'flags': [],
             'text': '瘧蚊吸入配子體，胃中雄配子體鞭毛化（exflagellation）、受精成合子。'},
            {'id': 'ookinete', 'zone': 'mosquito', 'label': '動合子穿過胃壁', 'flags': [],
             'text': '合子變成動合子（ookinete）穿過蚊胃壁。'},
            {'id': 'oocyst', 'zone': 'mosquito', 'label': '卵囊', 'flags': [],
             'text': '在胃壁外形成卵囊（oocyst），釋出子孢子移至唾液腺。'},
        ],
        'edges': [
            ['sporozoite', 'hepatocyte'], ['hepatocyte', 'liver-schizont'], ['hepatocyte', 'hypnozoite'], ['hypnozoite', 'liver-schizont'],
            ['liver-schizont', 'merozoite'], ['merozoite', 'ring'], ['ring', 'trophozoite'], ['trophozoite', 'schizont'],
            ['schizont', 'rupture'], ['rupture', 'merozoite'], ['merozoite', 'gametocyte'], ['gametocyte', 'exflagellation'],
            ['exflagellation', 'ookinete'], ['ookinete', 'oocyst'], ['oocyst', 'sporozoite'],
        ],
        'notes': [
            '輸血、共用針頭、先天感染直接注入紅血球期，沒有肝期，因此不會復發。',
            '血片中看得到：環狀體、活動體、分裂體、配子體；看不到子孢子與肝期。',
            '人是中間宿主（無性生殖）；雌瘧蚊是終宿主（有性生殖）。',
        ],
    },
}

EGG_SIZES = [
    # name, species id, kind, length [min,max] µm, width [min,max] or None, note, (vol, section)
    ('痢疾阿米巴囊體', 'e-histolytica', 'cyst', [10, 20], None, '4 核', ('v2', '6.1')),
    ('大腸阿米巴囊體', 'e-coli', 'cyst', [10, 35], None, '8 核', ('v2', '6.1')),
    ('哈氏阿米巴囊體', 'e-hartmanni', 'cyst', [5, 10], None, '4 核', ('v2', '6.1')),
    ('微小阿米巴囊體', 'endolimax-nana', 'cyst', [5, 10], None, '4 核', ('v2', '6.1')),
    ('嗜碘阿米巴囊體', 'iodamoeba', 'cyst', [5, 20], None, '1 核', ('v2', '6.1')),
    ('梨形鞭毛蟲囊體', 'giardia', 'cyst', [11, 14], None, '4 核', ('v2', '6.1')),
    ('大腸纖毛蟲囊體', 'balantidium', 'cyst', [40, 70], None, '', ('v2', '6.1')),
    ('隱孢子蟲卵囊', 'cryptosporidium', 'oocyst', [4, 6], None, '4 子孢子', ('v2', '6.1')),
    ('環孢子蟲卵囊', 'cyclospora', 'oocyst', [8, 10], None, '', ('v2', '6.1')),
    ('等孢子蟲卵囊', 'cystoisospora', 'oocyst', [20, 33], [10, 19], '2 孢子囊 × 4 子孢子', ('v2', '6.1')),
    ('中華肝吸蟲卵', 'clonorchis', 'egg', [27, 35], [11, 20], '燈泡形、有肩、卵蓋', ('v3', '1.6')),
    ('異形、橫川吸蟲卵', 'heterophyids', 'egg', [26, 30], [15, 17], '肩較不明顯', ('v3', '1.6')),
    ('槍狀肝吸蟲卵', 'fasciola', 'egg', [38, 45], [22, 30], '深褐色、厚殼', ('v3', '1.6')),
    ('衛氏肺吸蟲卵', 'paragonimus', 'egg', [80, 120], [45, 70], '金褐色、有肩卵蓋、後端殼增厚', ('v3', '1.6')),
    ('伊羅棘口吸蟲卵', 'echinostoma', 'egg', [83, 116], [58, 69], '大型有蓋、未發育', ('v3', '1.6')),
    ('肝蛭卵', 'fasciola', 'egg', [130, 150], [60, 90], '大型、小卵蓋、未發育', ('v3', '1.6')),
    ('薑片蟲卵', 'fasciolopsis', 'egg', [130, 140], [80, 85], '同肝蛭', ('v3', '1.6')),
    ('日本血吸蟲卵', 'schistosoma', 'egg', [70, 100], [50, 65], '無蓋、近圓、小側突', ('v3', '1.6')),
    ('曼森血吸蟲卵', 'schistosoma', 'egg', [114, 180], [45, 70], '無蓋、大側刺', ('v3', '1.6')),
    ('埃及血吸蟲卵', 'schistosoma', 'egg', [112, 170], [40, 70], '無蓋、端刺（尿液）', ('v3', '1.6')),
    ('廣節裂頭絛蟲卵', 'diphyllobothrium', 'egg', [58, 75], [40, 50], '有蓋、無肩', ('v3', '4.1')),
    ('帶絛蟲卵', 'taenia', 'egg', [30, 35], None, '輻射狀條紋、六鉤幼蟲', ('v3', '4.1')),
    ('短小包膜絛蟲卵', 'h-nana', 'egg', [30, 47], None, '極絲 4–8 根', ('v3', '4.1')),
    ('縮小包膜絛蟲卵', 'h-diminuta', 'egg', [70, 86], None, '無極絲', ('v3', '4.1')),
    ('蟯蟲卵', 'enterobius', 'egg', [50, 60], [20, 32], 'D 字形', ('v4', '5.1')),
    ('蛔蟲受精卵', 'ascaris', 'egg', [45, 75], [35, 50], '', ('v4', '5.1')),
    ('蛔蟲未受精卵', 'ascaris', 'egg', [85, 95], [43, 47], '', ('v4', '5.1')),
    ('鉤蟲卵', 'hookworm', 'egg', [56, 75], [36, 40], '4–8 細胞', ('v4', '5.1')),
    ('東方毛線蟲卵', 'trichostrongylus', 'egg', [75, 95], None, '16–32 細胞', ('v4', '5.1')),
    ('鞭蟲卵', 'trichuris', 'egg', [50, 55], [22, 25], '桶狀、兩端極塞', ('v4', '5.1')),
    ('菲律賓毛細線蟲卵', 'c-philippinensis', 'egg', [36, 45], [20, 20], '極塞扁平', ('v4', '5.1')),
    ('犬蛔蟲卵', 'toxocara', 'egg', [75, 90], None, '', ('v4', '5.1')),
    ('班氏微絲蟲', 'wuchereria', 'larva', [244, 296], None, '有鞘、尾端無核', ('v4', '5.1')),
    ('馬來微絲蟲', 'brugia', 'larva', [177, 230], None, '有鞘、尾端 2 核', ('v4', '5.1')),
    ('蟠尾微絲蟲', 'onchocerca', 'larva', [150, 350], None, '無鞘、皮膚切片', ('v4', '5.1')),
]
EGG_SIZES = [{'name': n, 'species': s, 'kind': k, 'length': l, 'width': w, 'note': note, 'ref': {'vol': r[0], 'num': r[1]}}
             for n, s, k, l, w, note, r in EGG_SIZES]

HOTSPOTS = {
    # p-falciparum
    'peb3277cfc263809d7755.jpg': [
        {'x': 0.567, 'y': 0.34, 'r': 0.17, 'label': '多重感染', 'note': '同一個紅血球裡有 2 個環狀體（惡性瘧特徵）'},
    ],
    'p5d21ff6b3ab313cc4b85.jpg': [
        {'x': 0.497, 'y': 0.386, 'r': 0.18, 'label': '多重感染', 'note': '同一個紅血球裡有 2 個環狀體（惡性瘧特徵）'},
    ],
    'p65924f2a64901d9e35b3.jpg': [
        {'x': 0.52, 'y': 0.312, 'r': 0.14, 'label': '雙染色質點', 'note': '環狀體纖細，一個環上有 2 個染色質點'},
    ],
    'p3280f5093357ebc3259f.jpg': [
        {'x': 0.617, 'y': 0.3, 'r': 0.14, 'label': '貼邊的環狀體', 'note': '環狀體貼在紅血球邊緣，可見雙染色質點'},
    ],
    'p957e2a0f9bcf3db4c42a.jpg': [
        {'x': 0.503, 'y': 0.457, 'r': 0.22, 'label': '紅血球不脹大', 'note': '被寄生的紅血球和旁邊的差不多大'},
    ],
    'p811c049a157b1e8b9e9f.jpg': [
        {'x': 0.517, 'y': 0.44, 'r': 0.24, 'label': '新月形配子體', 'note': '新月形（香蕉形）配子體，看到就是惡性瘧'},
    ],
    'p10f57afafbb88ff6efc5.jpg': [
        {'x': 0.51, 'y': 0.48, 'r': 0.29, 'label': '新月形配子體', 'note': '新月形（香蕉形）配子體，看到就是惡性瘧'},
    ],
    'p2c7a9b77ca2581c1be85.jpg': [
        {'x': 0.47, 'y': 0.42, 'r': 0.24, 'label': '新月形配子體', 'note': '新月形（香蕉形）配子體，看到就是惡性瘧'},
    ],
    # p-vivax
    'pde938119c821f3fd7a91.jpg': [
        {'x': 0.49, 'y': 0.517, 'r': 0.27, 'label': '許氏點', 'note': '被寄生的紅血球布滿細小紅點，許氏點細、多'},
    ],
    'p96a3fd0d0c6e7ae125db.jpg': [
        {'x': 0.466, 'y': 0.483, 'r': 0.26, 'label': '紅血球脹大＋許氏點', 'note': '紅血球脹大 1.5–2 倍；許氏點細、多'},
    ],
    'pf23e214ad281c8f1b14c.jpg': [
        {'x': 0.535, 'y': 0.577, 'r': 0.21, 'label': '阿米巴狀活動體', 'note': '形狀不規則、偽足狀細胞質'},
    ],
    'pe6824264a1c775cf510e.jpg': [
        {'x': 0.477, 'y': 0.487, 'r': 0.21, 'label': '阿米巴狀活動體', 'note': '細胞質不規則伸展，紅血球脹大'},
    ],
    'p85b064cc9bbdc3ee3f80.jpg': [
        {'x': 0.466, 'y': 0.417, 'r': 0.2, 'label': '阿米巴狀活動體', 'note': '間日瘧活動體＝阿米巴狀'},
    ],
    # p-ovale
    'pc96fffe326938498a259.jpg': [
        {'x': 0.53, 'y': 0.517, 'r': 0.28, 'label': '卵圓、鋸齒緣紅血球', 'note': '紅血球卵圓形、邊緣鋸齒狀（fimbriated）'},
    ],
    'pfc9487925f8738b43899.jpg': [
        {'x': 0.48, 'y': 0.5, 'r': 0.26, 'label': '卵圓、鋸齒緣紅血球', 'note': '紅血球拉長成卵圓形，兩端呈鋸齒狀'},
    ],
    'pedbde47a4be9124425a4.jpg': [
        {'x': 0.507, 'y': 0.533, 'r': 0.24, 'label': '鋸齒緣紅血球', 'note': '環狀體時期就能看到鋸齒邊緣'},
    ],
    'p3c3d72cd1cbe3d6bf4ca.jpg': [
        {'x': 0.504, 'y': 0.5, 'r': 0.29, 'label': '許氏點明顯', 'note': '卵圓瘧許氏點早出現且明顯'},
    ],
    'p2eb8d50514a1eba98f91.jpg': [
        {'x': 0.535, 'y': 0.5, 'r': 0.26, 'label': '許氏點明顯', 'note': '卵圓瘧許氏點早出現且明顯'},
    ],
    # p-malariae
    'pf710b4a19f9ce15fdbf7.jpg': [
        {'x': 0.485, 'y': 0.41, 'r': 0.21, 'label': '帶狀體（band form）', 'note': '活動體橫跨紅血球成帶狀'},
    ],
    'pb71e4f57db6811d965d8.jpg': [
        {'x': 0.5, 'y': 0.428, 'r': 0.19, 'label': '帶狀體（band form）', 'note': '活動體橫跨紅血球成帶狀'},
    ],
    'p69f5033fcc90b10dab21.jpg': [
        {'x': 0.43, 'y': 0.507, 'r': 0.2, 'label': '帶狀體（band form）', 'note': '帶狀活動體，紅血球不脹大'},
    ],
    'p7134f9f3baa457893c10.jpg': [
        {'x': 0.49, 'y': 0.441, 'r': 0.18, 'label': '籃狀體（basket form）', 'note': '三日瘧活動體呈帶狀、籃狀'},
    ],
    'p79f6c30edb17b68b4d64.jpg': [
        {'x': 0.497, 'y': 0.444, 'r': 0.2, 'label': '紅血球不脹大', 'note': '三日瘧被寄生的紅血球不脹大或變小'},
    ],
    'pf19fdf6bb40687866d68.jpg': [
        {'x': 0.5, 'y': 0.428, 'r': 0.22, 'label': '菊花狀分裂體', 'note': '成熟分裂體 6–12 個分裂小體（平均 8），排成菊花狀'},
    ],
    'p1de7711d7ea40903e600.jpg': [
        {'x': 0.497, 'y': 0.476, 'r': 0.25, 'label': '菊花狀分裂體', 'note': '分裂小體圍著中央的色素排成菊花狀'},
    ],
    'p5c4d07d024e3c4f6fd5a.jpg': [
        {'x': 0.493, 'y': 0.47, 'r': 0.25, 'label': '菊花狀分裂體', 'note': '成熟分裂體 6–12 個分裂小體（平均 8）'},
    ],
}
