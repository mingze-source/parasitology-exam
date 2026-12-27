// Every picture on the site is drawn by scripts/draw (sh scripts/draw/make.sh).
const files = import.meta.glob('../assets/drawn/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const drawn = (name: string): string | undefined => files[`../assets/drawn/${name}.webp`];

export type Tone = 'teal' | 'ochre' | 'rose' | 'blue' | 'leaf';
/** One figure for each chapter */
export const FIGURES: Record<string, { zh: string; la: string; tone: Tone }> = {
  intro: { zh: '低倍物鏡與染色玻片', la: '', tone: 'blue' },
  hemo: { zh: '錐蟲與紅血球裡的瘧原蟲環狀體', la: 'Trypanosoma, Plasmodium', tone: 'ochre' },
  amoeba: { zh: '吞了紅血球的痢疾阿米巴', la: 'Entamoeba histolytica', tone: 'blue' },
  flagellate: { zh: '梨形鞭毛蟲滋養體', la: 'Giardia lamblia', tone: 'rose' },
  coccidia: { zh: '貝氏等孢子球蟲卵囊', la: 'Cystoisospora belli', tone: 'leaf' },
  lungblood: { zh: '曼森血吸蟲，雄蟲抱著雌蟲', la: 'Schistosoma mansoni', tone: 'teal' },
  liverint: { zh: '中華肝吸蟲成蟲', la: 'Clonorchis sinensis', tone: 'ochre' },
  cestode: { zh: '豬肉絛蟲的頭節與體節', la: 'Taenia solium', tone: 'teal' },
  intnema: { zh: '鞭蟲、鞭蟲卵與蛔蟲卵', la: 'Trichuris trichiura', tone: 'blue' },
  tissnema: { zh: '血片裡有鞘的微絲蟲', la: 'Microfilaria', tone: 'leaf' },
  arthropod: { zh: '硬蜱', la: 'Ixodidae', tone: 'rose' },
};
/** The lab picture in its own units: its size, the microscope, and the two eyepieces (centre, half axes, tilt) as printed by render.cjs */
export const LAB = { w: 2400, h: 1120, scope: { x: 1478, y: 222, w: 420, h: 766 }, head: { x: 1462, y: 205, w: 330, h: 190 }, eyes: [{ x: 1519.1, y: 270.4, a: 41, b: 34.5 }, { x: 1596.4, y: 291.9, a: 41, b: 34.5 }], tilt: 2.089 };
