// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkAnswer, parseParasiteNames, speciesKey } from '../src/lib/grading.ts';
import { gradeFor } from '../src/lib/photoGrading.ts';
import { aliasedNames, otherNames } from '../src/lib/aliases.ts';
import { parseNote } from '../src/lib/noteFormat.ts';

const score = (input: string, answer: string) => checkAnswer(input, answer).score;

test('stage words inside a name are kept', () => {
  assert.deepEqual(parseParasiteNames('卵形瘧原蟲 Plasmodium ovale'), { chineseName: '卵形瘧原蟲', scientificName: 'Plasmodium ovale' });
  assert.equal(parseParasiteNames('杜氏利什曼原蟲 Leishmania donovani').scientificName, 'Leishmania donovani');
  assert.equal(parseParasiteNames('Cystoisospora belli oocyst').scientificName, 'Cystoisospora belli');
  assert.equal(parseParasiteNames('鞭蟲卵 Trichuris trichiura egg').chineseName, '鞭蟲');
});

test('a different species of the same genus is wrong', () => {
  assert.equal(score('Plasmodium vivax', '卵形瘧原蟲 Plasmodium ovale'), 0);
  assert.equal(score('Plasmodium falciparum', 'Plasmodium ovale'), 0);
  assert.equal(score('Entamoeba coli', '痢疾阿米巴 Entamoeba histolytica cyst'), 0);
  assert.equal(score('Trichuris trichura', 'Trichuris trichiura'), 0); // misspelt
});

test('scientific name: full, abbreviated, any case, with stage', () => {
  assert.equal(score('Plasmodium ovale', '卵形瘧原蟲 Plasmodium ovale'), 2);
  assert.equal(score('plasmodium  OVALE trophozoite', 'Plasmodium ovale'), 2);
  assert.equal(score('E. histolytica', '痢疾阿米巴 Entamoeba histolytica cyst'), 2);
  assert.equal(score('Entamoeba histolytica', '痢疾阿米巴 E. histolytica cyst'), 2);
  assert.equal(score('Leishmania donovani', '杜氏利什曼原蟲 Leishmania donovani'), 2);
  assert.equal(score('Cystoisospora belli', 'Cystoisospora belli oocyst'), 2);
  assert.equal(score('Giardia lamblia', 'Giardia lamblia (G. duodenalis) trophozoite'), 2);
});

test('genus-only answers ("spp.")', () => {
  assert.equal(score('Taenia', 'Taenia spp. egg'), 2);
  assert.equal(score('Taenia solium', 'Taenia spp. egg'), 2);
  assert.equal(score('Ascaris', 'Taenia spp. egg'), 0);
});

test('Chinese name', () => {
  assert.equal(score('梨形鞭毛蟲', '梨形鞭毛蟲 Giardia lamblia'), 1);
  assert.equal(score('卵形瘧原蟲', '卵形瘧原蟲 Plasmodium ovale'), 1);
  assert.equal(score('鞭蟲', '鞭蟲卵 Trichuris trichiura egg'), 1);
  assert.equal(score('中華肝吸蟲', '肝吸蟲 Clonorchis sinensis'), 1);
  assert.equal(score('蟯蟲', '鞭蟲 Trichuris trichiura'), 0);
  assert.equal(score('三日瘧原蟲', '間日瘧原蟲 Plasmodium vivax'), 0);
});

test('listing several species does not score', () => {
  assert.equal(score('間日瘧原蟲 惡性瘧原蟲 三日瘧原蟲', '間日瘧原蟲 Plasmodium vivax'), 0);
});

test('empty input', () => {
  assert.equal(score('   ', 'Plasmodium ovale'), 0);
});

test('stages of one species share a key', () => {
  assert.equal(speciesKey('Entamoeba histolytica cyst'), speciesKey('痢疾阿米巴 Entamoeba histolytica trophozoite'));
});

test('notes: metres stay metres, micrometres are tidied', () => {
  const text = (raw: string) => parseNote(raw).map(b => b.text).join('|');
  assert.match(text('成蟲長 4-10 m，節片上千。'), /4-10 m，/);
  assert.match(text('卵 30-40um，卵殼厚。'), /30-40 μm，/);
  assert.match(text('包囊 10 µm。'), /10 μm。/);
});

const bank = JSON.parse(fs.readFileSync('content/learn/bank.json', 'utf8'));
const scores = (input: string, zh: string) => [...new Set(bank.filter((q: any) => q.zh === zh).map((q: any) => gradeFor(input, q).score))];

test('other names of a species score on every photo of it', () => {
  for (const zh of aliasedNames) {
    assert.ok(bank.some((q: any) => q.zh === zh), zh);
    for (const name of otherNames(zh)) assert.deepEqual(scores(name, zh), [/[一-龥]/.test(name) ? 1 : 2], `${name} for ${zh}`);
  }
  assert.deepEqual(scores('溶組織阿米巴囊體', '痢疾阿米巴'), [1]);
});

test('a relative with a similar name does not score', () => {
  assert.deepEqual(scores('犬蛔蟲', '蛔蟲'), [0]);
  assert.deepEqual(scores('弓蛔蟲', '蛔蟲'), [0]);
  assert.deepEqual(scores('蛔蟲', '犬蛔蟲'), [0]);
  assert.deepEqual(scores('美洲錐蟲', '美洲鉤蟲'), [0]);
  assert.deepEqual(scores('縮小包膜絛蟲', '短小包膜絛蟲'), [0]);
  assert.deepEqual(scores('人蛔蟲卵', '蛔蟲'), [1]);
});

test('singular and plural English names score the same', () => {
  const same = (a: string, b: string) => {
    const photos = bank.filter((q: any) => q.accepted.some((s: string) => [a, b].includes(s.toLowerCase())));
    assert.ok(photos.length, a);
    for (const q of photos) for (const w of [a, b]) assert.equal(gradeFor(w, q).score, 2, `${w} for ${q.id}`);
  };
  same('platelet', 'platelets');
  same('howell-jolly body', 'howell-jolly bodies');
  same('white blood cell', 'white blood cells');
  same('flea', 'fleas');
  same('sand fly', 'sand flies');
  same('housefly', 'houseflies');
  // Latin names keep their last "s"
  const hominis = bank.find((q: any) => q.en === 'Blastocystis hominis');
  assert.equal(gradeFor('Blastocystis homini', hominis).score, 0);
  assert.deepEqual(scores('platelets', '鞭蟲'), [0]);
});
