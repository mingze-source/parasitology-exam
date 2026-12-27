// Everything on the bench that can be opened, and what there is to know about it. Facts follow the course notes.
// places.json holds where each thing stands in the drawing; scripts/draw/make.sh cuts the close-ups from it.
import places from './places.json';

export interface LabItem { id: string; zh: string; en: string; sci?: boolean; facts: string[]; to: string; more: string }
export const PLACES = places as unknown as Record<string, [number, number, number, number]>;
/** Room around a thing in its close-up, in units of the drawing */
export const MARGIN = 40;

const s = (id: string) => ({ to: `/learn/s/${id}`, more: '看這種蟲的筆記' });
const STOOL = { to: '/learn/t/t-stool', more: '看糞便檢查筆記' }, BLOOD = { to: '/learn/t/t-blood', more: '看血液抹片筆記' };

export const ITEMS: LabItem[] = [
  { id: 'egg-ascaris', zh: '蛔蟲受精卵', en: 'Ascaris lumbricoides', sci: true, ...s('ascaris'), facts: ['45–75 × 35–50 µm，外層有乳頭狀突起。', '未受精卵比較長，85–95 × 43–47 µm，比重大，浮游法會漏掉，要改用沉澱法。', '雌蟲每天約產 20 萬個卵，直接塗抹就容易找到。'] },
  { id: 'egg-trichuris', zh: '鞭蟲卵', en: 'Trichuris trichiura', sci: true, ...s('trichuris'), facts: ['50–55 × 22–25 µm，酒桶狀、黃棕色。', '兩端各有一個透明卵塞，是最好認的特徵。', '在土壤約 2–4 週發育成含胚卵，吞入後才會感染。'] },
  { id: 'egg-hookworm', zh: '鉤蟲卵', en: 'hookworm', ...s('hookworm'), facts: ['56–75 × 36–40 µm，殼薄無色，裡面是 4–8 個細胞。', '卵細胞和殼之間有清楚的空隙。', '十二指腸鉤蟲和美洲鉤蟲的卵長得一樣，要看幼蟲或成蟲才能分。'] },
  { id: 'egg-mansoni', zh: '曼森血吸蟲卵', en: 'Schistosoma mansoni', sci: true, ...s('schistosoma'), facts: ['114–180 × 45–70 µm，側面有一根大刺，沒有卵蓋。', '殼裡已經是成熟毛蚴。', '看刺的位置分種：埃及是端刺、曼森是大側刺、日本是小側突。'] },
  { id: 'egg-taenia', zh: '帶絛蟲卵', en: 'Taenia spp.', sci: true, ...s('taenia'), facts: ['直徑 30–35 µm，厚殼上有輻射狀條紋，裡面是六鉤幼蟲。', '豬肉絛蟲和牛肉絛蟲的卵完全相同，看卵分不出種。', '有放射紋的花粉粒很像，但花粉沒有小鉤。'] },
  { id: 'egg-clonorchis', zh: '中華肝吸蟲卵', en: 'Clonorchis sinensis', sci: true, ...s('clonorchis'), facts: ['27–35 × 11–20 µm，是最小的人體吸蟲卵之一。', '燈泡形，有卵蓋，蓋子旁邊有肩，另一端有小突起。', '排出時裡面已經是成熟毛蚴。'] },
  { id: 'jar-saginata', zh: '牛肉絛蟲標本', en: 'Taenia saginata', sci: true, ...s('taenia'), facts: ['成蟲 4–8 公尺，有 1,000–2,000 節。', '頭節有 4 個吸盤，沒有額嘴和小鉤。', '受孕節片的子宮單側主分枝 15–20 支；豬肉絛蟲只有 7–13 支。', '節片會單節自己爬出肛門。'] },
  { id: 'jar-ascaris', zh: '蛔蟲標本', en: 'Ascaris lumbricoides', sci: true, ...s('ascaris'), facts: ['人體最大的腸道線蟲，雌蟲 20–35 公分，雄蟲 15–30 公分。', '口有 3 片唇；雄蟲尾端捲曲，有 2 根交合刺。', '幼蟲會經過肝、心、肺再回到小腸，肺移行期可能出現 Löffler 症候群。'] },
  { id: 'methylene', zh: '亞甲藍', en: 'Methylene blue', to: '/learn/t/t-stool', more: '看永久染色筆記', facts: ['改良抗酸染色的復染劑：卵囊紅、背景藍，用來找隱孢子蟲、環孢子蟲和等孢子蟲。', '也能染糞便裡的白血球，幫忙判斷是不是侵襲性腹瀉。', '弓蟲的 Sabin-Feldman 試驗用鹼性亞甲藍：有抗體時，速殖子不著色。'] },
  { id: 'beaker', zh: '滴管、鑷子和竹籤', en: 'dropper, forceps, applicators', ...STOOL, facts: ['直接塗抹先滴一滴生理食鹽水，再用竹籤挑綠豆大小的糞便，約 2 mg。', '優先挑有黏液或血的部位。', '塗片的厚度，以隔著玻片還看得出書上的字為準。'] },
  { id: 'giemsa', zh: '吉姆沙染液', en: 'Giemsa stain', ...BLOOD, facts: ['血液寄生蟲的標準染色：瘧原蟲、巴貝氏蟲、錐蟲、微絲蟲。', '用 pH 7.0–7.2 的緩衝液稀釋。', '瘧原蟲的核染成紅色、細胞質藍色，許氏點和茅氏點是粉紅色。'] },
  { id: 'eosin', zh: '伊紅', en: 'Eosin Y', ...STOOL, facts: ['MIF 裡的紅色染劑，用來襯托細胞和背景。', 'Liu 染色的 A 液也含伊紅，和亞甲藍、甲醇配在一起。', 'MIF 可以同時固定、染色和濃縮。'] },
  { id: 'iodine', zh: '碘液', en: 'Lugol’s iodine', ...STOOL, facts: ['染出囊體的核和肝醣；嗜碘阿米巴的大肝醣泡會變深褐色。', '碘液會殺死活動體，所以要和食鹽水片一起做。', '配 MIF 時，儲存液和碘液是 15：1，碘會揮發，24 小時內用完。'] },
  { id: 'body', zh: '雙眼顯微鏡', en: 'binocular microscope', ...STOOL, facts: ['總放大倍率等於目鏡乘以物鏡：10× 目鏡配 40× 物鏡就是 400 倍。', '蟲卵用 100–400 倍，原蟲要用 1000 倍油鏡看核。', '大小是鑑別的關鍵，目鏡測微器要先校正再量。'] },
  { id: 'objectives', zh: '物鏡轉盤', en: 'objectives', ...STOOL, facts: ['先用 4× 找焦點，再用 10× 蛇行掃完整片，最後換 40× 確認。', '鏡身上的 10×/0.25，前面是倍率，後面是數值孔徑；數值孔徑越大，能分辨的細節越小。', '色環用來辨認倍率，黃色是 10×，藍色是 40×。'] },
  { id: 'stage', zh: '載物台和玻片', en: 'mechanical stage', ...STOOL, facts: ['用旋鈕移動玻片，一排接一排蛇行看，才不會漏掉視野。', '玻片夾好再換高倍，避免鏡頭撞到玻片。', '在目鏡裡看到的方向和實際移動方向相反。'] },
  { id: 'condenser', zh: '聚光器和光源', en: 'condenser and lamp', ...STOOL, facts: ['聚光器把光集中到玻片上，光圈控制對比。', '看沒染色的食鹽水片時把光圈縮小，透明的囊體和蟲卵比較明顯。', '換高倍時視野會變暗，要把光調亮。'] },
  { id: 'focus', zh: '調焦輪', en: 'coarse and fine focus', ...STOOL, facts: ['大的是粗調，小的是微調。', '粗調只在低倍使用；40× 以上只轉微調。', '看蟲卵時慢慢轉微調，可以看出卵殼、卵蓋和裡面的構造在不同深度。'] },
  { id: 'oil', zh: '鏡油', en: 'immersion oil', ...STOOL, facts: ['40× 轉到 100× 之間，滴一小滴在玻片上。', '鏡油的折射率約 1.515，和玻璃接近，光線比較不會折射跑掉。', '用完以拭鏡紙沾酒精或專用清潔液擦掉，不要用一般衛生紙。'] },
  { id: 'rack', zh: '試管架', en: 'five tubes', ...STOOL, facts: ['EDTA：抗凝全血，做厚片和薄片找血液寄生蟲。', '血清：上層淡黃色，用來驗抗體，例如弓蟲的 IgM、IgG。', '沉澱：離心後由上到下是乙酸乙酯、脂肪塞、福馬林、沉渣，蟲卵在沉渣裡。', '浮游：飽和液比重約 1.20，線蟲卵會浮到液面，用蓋玻片沾起來。', 'MIF：糞便在集卵瓶裡同時固定和染色。'] },
  { id: 'jar-trichuris', zh: '鞭蟲標本', en: 'Trichuris trichiura', sci: true, ...s('trichuris'), facts: ['長 30–50 mm，前面約 3/5 細得像鞭子，後面 2/5 粗。', '用細的前端穿進盲腸和大腸的黏膜。', '幼童重度感染會有血便、貧血和直腸脫垂。', '幼蟲不經過肺，也沒有自體感染。'] },
  { id: 'slides', zh: '教學玻片盒', en: 'teaching slides', ...BLOOD, facts: ['薄片用甲醇固定，保留紅血球，用來分種和算寄生率。', '厚片不固定，染色時溶血，用來篩檢，敏感度約是薄片的 20–40 倍。', 'Trichrome 用來看腸道原蟲的核；抗酸染色用來找隱孢子蟲。'] },
  { id: 'notebook', zh: '畫蟲卵的筆記本', en: 'lab notebook', to: '/learn/compare', more: '開啟比較工具', facts: ['認蟲卵照這個順序看：大小、形狀、殼的厚薄、有沒有卵蓋或刺、裡面是什麼。', '由小到大：中華肝吸蟲、帶絛蟲、鞭蟲、鉤蟲、曼森血吸蟲。', '自己畫一次，再把特徵標上去，比只看照片記得牢。'] },
  { id: 'pencil', zh: '鉛筆', en: 'pencil', ...STOOL, facts: ['玻片磨砂端用鉛筆寫，甲醇、酒精和染劑洗不掉。', '原子筆和一般簽字筆遇到酒精會溶掉。', '塗片前先標好病人資料，再放檢體。'] },
  { id: 'plate-worm', zh: '洋菜平板：糞小桿線蟲', en: 'Strongyloides stercoralis', sci: true, ...s('strongyloides'), facts: ['糞便放在洋菜平板中央，幼蟲爬出來會帶著細菌走，留下彎曲的菌落痕跡。', '新鮮糞便裡看到的是桿狀幼蟲，不是卵。', '桿狀幼蟲口腔短、生殖原基大；鉤蟲的正好相反。'] },
  { id: 'plate-amoeba', zh: '非營養洋菜＋大腸桿菌', en: 'free-living amoebae', ...s('acanthamoeba'), facts: ['培養棘阿米巴和福氏內格里阿米巴：先塗大腸桿菌，阿米巴吃細菌長大。', '角膜炎病人的角膜刮取物可以塗在這種平板上。', '用自來水沖洗隱形眼鏡，是棘阿米巴角膜炎的危險因子。'] },
  { id: 'drawer-swab', zh: '竹籤和棉棒', en: 'applicators, swabs', ...STOOL, facts: ['竹籤用來挑糞便、塗勻抹片，用一次就丟。', 'MIF 離心後倒掉上清，用棉棒把管壁的脂肪擦乾淨，再吸沉渣鏡檢。'] },
  { id: 'drawer-gloves', zh: '手套和口罩', en: 'gloves, masks', ...STOOL, facts: ['新鮮檢體可能有感染力，處理時全程戴手套，結束後洗手。', '豬肉絛蟲卵吞下去會得囊蟲症，沾到手很危險。', '糞小桿線蟲的絲狀幼蟲會鑽皮膚，不要徒手碰培養物。'] },
  { id: 'drawer-coverslip', zh: '載玻片和蓋玻片', en: 'slides, coverslips', ...STOOL, facts: ['蓋玻片先讓一邊碰到液滴，再斜斜放下，比較不會有氣泡。', '氣泡的邊又黑又圓，初學時常被當成囊體或蟲卵。'] },
  { id: 'drawer-gauze', zh: '紗布和離心管', en: 'gauze, centrifuge tubes', ...STOOL, facts: ['沉澱法先用紗布濾掉粗渣，再以 1,500 rpm 離心 5 分鐘。', '沉渣加 10% 福馬林 3 mL，再加乙醚或乙酸乙酯 2 mL，用力搖 30 秒。', '沉澱法適用各種蟲卵，有卵蓋的卵和血吸蟲卵都要用它。'] },
  { id: 'drawer-lenspaper', zh: '拭鏡紙', en: 'lens paper', ...STOOL, facts: ['油鏡用完馬上擦，鏡油乾掉會留在鏡片上。', '衛生紙的纖維粗，會刮傷鏡片。'] },
  { id: 'drawer-tape', zh: '透明膠帶', en: 'cellophane tape', ...s('enterobius'), facts: ['膠帶法用來找蟯蟲卵，帶絛蟲卵也可能黏到。', '早上起床後、排便和洗澡之前，黏肛門周圍的皮膚，再貼到玻片上鏡檢。'] },
];
