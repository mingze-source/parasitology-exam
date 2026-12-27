// Puts exam-bank photos on species pages that have none yet, and gives those species a cover photo.
//   npx tsx scripts/link-photos.ts [species=cover-photo-id ...]
// Species that already have photos are left as they are.
import fs from 'fs';
import { matchSpecies } from '../src/learn/match';

const dir = new URL('../content/learn/', import.meta.url);
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const write = (f: string, v: unknown) => fs.writeFileSync(new URL(f, dir), JSON.stringify(v));
const covers = new Map(process.argv.slice(2).map(a => a.split('=') as [string, string]));

const index = read('index.json');
const bank: any[] = read('bank.json');
for (const s of index.species) {
  if (s.thumb) continue;
  const groups = new Map<string, any[]>();
  for (const q of bank) if (matchSpecies(q.answer, index) === s.id) groups.set(q.answer, [...(groups.get(q.answer) || []), q]);
  // Take turns between answers (瘧蚊, 家蚊, 斑蚊…), so the first page shows each of them
  const photos = [...groups.values()].flatMap(g => g.map((q, turn) => ({ q, turn }))).sort((a, b) => a.turn - b.turn).map(x => x.q);
  if (!photos.length) { console.log(s.id, '題庫沒有照片'); continue; }
  const cover = photos.find(q => q.id === covers.get(s.id)) || photos[0];
  const ordered = [cover, ...photos.filter(q => q !== cover)];
  const doc = read(`species/${s.id}.json`);
  doc.parts.unshift({
    title: '跑考圖片與來源', tab: 'morph', shared: false,
    ref: { vol: 'local', num: '', title: '圖庫', chapter: '', volTitle: '本機圖庫' },
    blocks: ordered.map(q => ({
      type: 'figure', file: q.file, id: q.id, caption: q.answer, tiles: [{ file: q.file, label: '1', w: 1, h: 1 }],
      source: { keys: [], drawn: false, text: q.source.provider, file: q.file },
    })),
  });
  s.thumb = cover.file;
  s.photos = s.figures = ordered.length;
  write(`species/${s.id}.json`, doc);
  console.log(s.id, ordered.length, cover.answer);
}
write('index.json', index);
