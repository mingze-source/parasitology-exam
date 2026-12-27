import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { portraitIdOfClass } from '../src/lib/portraitClass';

const read = (f: string) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const portraits: { id: string; species: string; zh: string; cap: string }[] = read('src/lib/portraits.json');

test('84 種蟲各有一張插圖，沒有重複也沒有多餘的檔案', () => {
  assert.equal(portraits.length, 84);
  assert.equal(new Set(portraits.map(t => t.id)).size, 84);
  assert.deepEqual(fs.readdirSync(new URL('../src/assets/species', import.meta.url)).sort(), portraits.map(t => `${t.id}.webp`).sort());
});

test('每一個蟲種頁都有插圖', () => {
  const pages: string[] = read('content/learn/index.json').species.map((s: { id: string }) => s.id);
  const drawn = new Set(portraits.map(t => t.species).filter(Boolean));
  assert.deepEqual(pages.filter(id => !drawn.has(id)), []);
  assert.deepEqual([...drawn].filter(id => !pages.includes(id)), []);
});

test('影像辨識的每一種蟲都對到自己的插圖', () => {
  const classes: { key: string; species: string | null; kind: string }[] = read('public/models/identify/meta.json').classes;
  const ids = classes.filter(c => c.kind !== 'other').map(portraitIdOfClass);
  assert.deepEqual([...ids].sort(), portraits.map(t => t.id).sort());
});
