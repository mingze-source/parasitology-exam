// Other names a student may write for a species, by the Chinese name the question bank uses.
// They count on every photo of that species, so the same answer never scores differently from
// photo to photo. Only true synonyms belong here: not relatives, diseases, or misspellings.
const NAMES: Record<string, string[]> = {
  // 原蟲
  痢疾阿米巴: ['溶組織阿米巴', '溶組織內阿米巴', '痢疾內阿米巴', '痢疾變形蟲', '相異阿米巴'],
  嗜碘阿米巴: ['布氏嗜碘阿米巴', 'Iodamoeba bütschlii', 'Iodamoeba butschlii', 'I. bütschlii', 'I. butschlii'],
  人芽囊原蟲: ['芽囊原蟲', 'Blastocystis', 'Blastocystis spp.', 'Blastocystis sp.'],
  福氏內格里阿米巴: ['福氏內格里', '福氏內格里原蟲', '食腦阿米巴'],
  梨形鞭毛蟲: ['梨形蟲', '腸梨形鞭毛蟲', '賈第蟲', '賈第鞭毛蟲', '藍氏賈第鞭毛蟲', '蘭氏賈第鞭毛蟲',
    'Giardia duodenalis', 'Giardia intestinalis', 'G. duodenalis', 'G. intestinalis'],
  陰道滴蟲: ['陰道毛滴蟲', '陰道鞭毛蟲'],
  大腸纖毛蟲: ['結腸小袋纖毛蟲', '小袋纖毛蟲', 'Neobalantidium coli', 'Balantioides coli'],
  貝氏等孢子蟲: ['貝氏等孢球蟲', '貝氏囊等孢球蟲', '等孢子蟲', '等孢球蟲', 'Cystoisospora belli', 'C. belli'],
  隱孢子蟲: ['隱胞子蟲', '微小隱孢子蟲', '人隱孢子蟲', 'Cryptosporidium', 'Cryptosporidium spp.', 'Cryptosporidium hominis', 'C. hominis'],
  弓蟲: ['弓形蟲', '弓漿蟲', '剛地弓形蟲', '剛地弓漿蟲', '剛地弓蟲'],
  巴貝氏蟲: ['巴貝斯蟲', '巴貝氏原蟲', '巴貝西亞原蟲', '焦蟲'],
  枯西氏錐蟲: ['克氏錐蟲', '枯氏錐蟲', '美洲錐蟲'],
  惡性瘧原蟲: ['熱帶瘧原蟲'],
  卵圓瘧原蟲: ['卵形瘧原蟲', '卵形瘧', '卵圓瘧', '卵圓形瘧原蟲'],
  三日瘧原蟲: ['四日瘧原蟲', '四日瘧'],
  // 吸蟲
  中華肝吸蟲: ['肝吸蟲', '東方肝吸蟲', '華支睪吸蟲', '中華分支睪吸蟲', 'Opisthorchis sinensis', 'O. sinensis'],
  泰國肝吸蟲: ['香貓肝吸蟲', '麝貓肝吸蟲', '麝貓後睪吸蟲'],
  牛羊肝吸蟲: ['肝蛭', '牛羊肝蛭', '羊肝吸蟲', '肝片吸蟲'],
  布氏薑片蟲: ['薑片蟲', '姜片蟲', '布氏姜片蟲', '薑片吸蟲'],
  異形異形吸蟲: ['異形吸蟲'],
  橫川氏腸吸蟲: ['橫川吸蟲', '橫川氏吸蟲'],
  衛氏肺吸蟲: ['肺吸蟲', '衛氏並殖吸蟲', 'Paragonimus', 'Paragonimus spp.'],
  日本血吸蟲: ['日本住血吸蟲'],
  曼氏血吸蟲: ['曼森血吸蟲', '曼生血吸蟲', '曼氏住血吸蟲', '曼森住血吸蟲'],
  埃及血吸蟲: ['埃及住血吸蟲'],
  // 絛蟲
  廣節裂頭絛蟲: ['闊節裂頭絛蟲', '魚絛蟲', 'Dibothriocephalus latus'],
  曼氏裂頭絛蟲: ['曼生裂頭絛蟲', '曼森裂頭絛蟲', '曼氏迭宮絛蟲', '曼氏疊宮絛蟲', '裂頭蚴', 'Sparganum',
    'Spirometra', 'Spirometra spp.', 'Spirometra mansonoides', 'Spirometra erinaceieuropaei'],
  包生絛蟲: ['包蟲囊', '細粒包生絛蟲'],
  短小包膜絛蟲: ['短小胞膜絛蟲', '短小膜殼絛蟲', '微小膜殼絛蟲', 'Rodentolepis nana'],
  縮小包膜絛蟲: ['縮小胞膜絛蟲', '縮小膜殼絛蟲'],
  犬複殖器絛蟲: ['犬複孔絛蟲', '瓜實絛蟲', '犬絛蟲'],
  亞洲絛蟲: ['亞洲帶絛蟲', '亞洲無鉤絛蟲', 'Taenia saginata asiatica'],
  // 線蟲
  蛔蟲: ['人蛔蟲', '似蚓蛔線蟲'],
  鞭蟲: ['毛首鞭蟲', '人鞭蟲'],
  十二指腸鉤蟲: ['鉤蟲', 'Hookworm'],
  美洲鉤蟲: ['鉤蟲', 'Hookworm'],
  錫蘭鉤蟲: ['鉤蟲', 'Hookworm'],
  東方毛線蟲: ['東方毛圓線蟲', '毛圓線蟲', 'Trichostrongylus', 'Trichostrongylus spp.'],
  糞小桿線蟲: ['糞線蟲', '糞桿線蟲', '糞類圓線蟲'],
  菲律賓毛線蟲: ['菲律賓毛細線蟲', 'Paracapillaria philippinensis'],
  肝毛線蟲: ['肝毛細線蟲', 'Calodium hepaticum'],
  犬蛔蟲: ['犬弓蛔蟲'],
  廣東住血線蟲: ['廣東血線蟲', '鼠肺線蟲'],
  班氏絲蟲: ['班氏血絲蟲', '班氏微絲蟲', '班克羅夫特絲蟲', '班克氏絲蟲'],
  馬來絲蟲: ['馬來血絲蟲', '馬來微絲蟲'],
  羅阿羅阿絲蟲: ['羅阿絲蟲', '眼蟲', '非洲眼蟲'],
  蟠尾絲蟲: ['旋盤尾絲蟲', '蟠尾線蟲'],
  旋毛蟲: ['旋毛線蟲'],
  // 節肢動物
  白蛉: ['沙蠅'],
  陰蝨: ['恥蝨', '陰虱', 'Phthirus pubis'],
  疥蟎: ['疥癬蟲'],
};

export const otherNames = (zh: string): string[] => NAMES[zh] || [];
export const aliasedNames = Object.keys(NAMES);
