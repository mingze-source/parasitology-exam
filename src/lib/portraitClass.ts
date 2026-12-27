// Which drawing stands for a class of the identification model: classes that share a species page are told apart by name.
import type { Portrait } from './portraits';

const BY_KEY: Record<string, string> = {
  曼氏血吸蟲: 's-mansoni', 日本血吸蟲: 's-japonicum', 埃及血吸蟲: 's-haematobium', 恙蟎: 'chigger', 疥蟎: 'sarcoptes', 蠕型蟎: 'demodex',
  獵蝽: 'reduviid', 臭蟲: 'cimex', 體蝨頭蝨: 'pediculus', 陰蝨: 'pthirus', 美麗筒線蟲: 'gongylonema', 胰臟吸蟲: 'eurytrema',
};
export const portraitIdOfClass = (c: { key: string; species: string | null }) => BY_KEY[c.key] || c.species || '';
export const findPortrait = (portraits: Portrait[], c: { key: string; species: string | null }) => { const id = portraitIdOfClass(c); return portraits.find(t => t.id === id); };
