// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { askFeatures, average, blackSurround, boxesFrom, centreOf, fieldCircle, lengthInField, measured, peaks, readFeatures, percent, rank, lengthWeight, softmax, standsOut, tellApart, type IdentifyClass, type IdentifyMeta, withView } from '../src/lib/identifyScore.ts';

const cls = (key: string, over: Partial<IdentifyClass> = {}): IdentifyClass => ({
  key, zh: key, latin: '', species: key, group: '線蟲', kind: 'parasite', specimens: ['stool'], spans: [], features: [], byStage: [], photos: 50, tested: 10, top1: 9, top3: 10, ...over,
});
const meta = (classes: IdentifyClass[]): IdentifyMeta => ({
  version: 't', input: 256, temperature: 1, sure: 0.7, likely: 0.55, unsure: 0.25, finder: 0.15, fewPhotos: 40, minCosine: 0.5,
  overall: { top1: 0.8, top3: 0.9, tested: 100, sureAccuracy: 0.9, sureShare: 0.7, likelyAccuracy: 0.6, likelyShare: 0.1 }, stages: ['蟲卵'], features: [{ name: '有卵蓋', ok: true, at: 0.5 }, { name: '有肩', ok: true, at: 0.5 }, { name: '含幼蟲', ok: false, at: 0.5 }], classes,
});

test('softmax sums to one and stays finite with large logits', () => {
  const p = softmax([1000, 999, -1000]);
  assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(p[0] > p[1] && p[1] > p[2]);
  assert.ok(softmax([2, 1], 0.5)[0] > softmax([2, 1], 1)[0]);
});

test('several photos are averaged', () => assert.deepEqual(average([[1, 0], [0, 1]]), [0.5, 0.5]));

test('verdict follows the thresholds', () => {
  const m = meta([cls('a'), cls('b'), cls('c'), cls('d'), cls('e'), cls('f')]);
  assert.equal(rank([0.8, 0.2, 0, 0, 0, 0], m).verdict, 'match');
  assert.equal(rank([0.5, 0.5, 0, 0, 0, 0], m).verdict, 'candidates');
  assert.equal(rank([0.2, 0.2, 0.2, 0.2, 0.1, 0.1], m).verdict, 'unknown');
  assert.equal(rank([0.9, 0.1, 0, 0, 0, 0], m, { cosine: 0.3 }).verdict, 'unknown');
  assert.equal(rank([0.9, 0.1, 0, 0, 0, 0], m, { cosine: 0.9 }).verdict, 'match');
});

test('between the two thresholds the first name is given as the probable one', () => {
  const m = { ...meta([cls('a'), cls('b'), cls('rare', { photos: 5 }), cls('worm', { specimens: ['worm'] })]), stages: ['蟲卵', '成蟲'] };
  assert.equal(rank([0.6, 0.4, 0, 0], m).verdict, 'likely');
  assert.equal(rank([0.54, 0.46, 0, 0], m).verdict, 'candidates');
  assert.equal(rank([0.4, 0, 0.6, 0], m).verdict, 'candidates');
  assert.equal(rank([0.4, 0, 0, 0.6], m, { stage: [0, 1] }).verdict, 'candidates');
});

test('ticking features never makes an unsure answer sure', () => {
  const m = meta([cls('a', { features: ['有卵蓋'] }), cls('b')]);
  const r = rank([0.6, 0.4], m, { features: ['有卵蓋'] });
  assert.ok(r.candidates[0].similarity > m.sure);
  assert.equal(r.verdict, 'likely');
  assert.equal(rank([0.8, 0.2], m, { features: ['有卵蓋'] }).verdict, 'match');
});

test('two species are told apart by the features of the stage in view', () => {
  const a = cls('a', { features: ['八核', '圓形', '偽足'], byStage: [['八核', '圓形'], ['偽足']] }), b = cls('b', { features: ['四核以內', '圓形'], byStage: [['四核以內', '圓形'], []] });
  assert.deepEqual(tellApart(a, b, 0), { a: ['八核'], b: ['四核以內'] });
  assert.deepEqual(tellApart(a, b, 1), { a: ['偽足'], b: ['四核以內'] });
  assert.deepEqual(tellApart(a, a), { a: [], b: [] });
});

test('at least three candidates, best first, five at most', () => {
  const m = meta('abcdef'.split('').map(k => cls(k)));
  assert.deepEqual(rank([0, 0.99, 0.01, 0, 0, 0], m).candidates.map(c => c.cls.key).slice(0, 2), ['b', 'c']);
  assert.equal(rank([0, 1, 0, 0, 0, 0], m).candidates.length, 3);
  assert.equal(rank([0.3, 0.3, 0.1, 0.1, 0.1, 0.1], m).candidates.length, 5);
});

test('a whole worm is not judged by the published length of its eggs', () => {
  const m = meta([cls('ascaris', { specimens: ['stool', 'worm'], spans: [[[45, 75]]] }), cls('malaria', { specimens: ['blood'] })]);
  const r = rank([0.6, 0.4], m, { specimen: 'worm', length: [200000, 300000], stage: [1] });
  assert.equal(r.candidates[0].cls.key, 'ascaris');
  assert.ok(Math.abs(r.candidates[0].similarity - 1) < 1e-9);
});

test('an adult worm is offered as a candidate, never as a sure answer', () => {
  const m = { ...meta([cls('ascaris', { specimens: ['stool', 'worm'] }), cls('malaria', { specimens: ['blood'] })]), stages: ['蟲卵', '成蟲'] };
  assert.equal(rank([0.97, 0.03], m, { stage: [0.1, 0.9] }).verdict, 'candidates');
  assert.equal(rank([0.97, 0.03], m, { specimen: 'worm', stage: [0.9, 0.1] }).verdict, 'candidates');
  assert.equal(rank([0.97, 0.03], m, { stage: [0.9, 0.1] }).verdict, 'match');
});

test('a species with too few training photos is only offered as a candidate', () => {
  const m = meta([cls('rare', { photos: 39 }), cls('common', { photos: 40 }), cls('debris', { kind: 'other', photos: 5 })]);
  assert.deepEqual([rank([0.9, 0.1, 0], m)].map(r => [r.verdict, r.scarce])[0], ['candidates', true]);
  assert.deepEqual([rank([0.1, 0.9, 0], m)].map(r => [r.verdict, r.scarce])[0], ['match', false]);
  assert.equal(rank([0.1, 0, 0.9], m).verdict, 'none');
});

test('specimen drops other parasites but keeps look-alikes', () => {
  const m = meta([cls('egg'), cls('malaria', { specimens: ['blood'] }), cls('debris', { kind: 'other', specimens: [], species: null })]);
  const r = rank([0.5, 0.2, 0.3], m, { specimen: 'blood' });
  assert.deepEqual(r.candidates.map(c => c.cls.key), ['debris', 'malaria', 'egg']);
  assert.equal(r.candidates[2].similarity, 0);
});

test('measured length moves the ranking', () => {
  const m = meta([cls('fasciola', { spans: [[[130, 150]]] }), cls('clonorchis', { spans: [[[27, 35]]] })]);
  assert.equal(rank([0.6, 0.4], m, { length: measured(30) }).candidates[0].cls.key, 'clonorchis');
  assert.equal(rank([0.6, 0.4], m, { length: measured(140) }).candidates[0].cls.key, 'fasciola');
  assert.equal(lengthWeight([[[27, 35]]], measured(25)), 1);
  assert.equal(lengthWeight([], measured(500)), 1);
  assert.equal(lengthWeight([[[27, 35]]], measured(300)), 0.02);
  // The stage seen decides which range counts: a 200 µm object is no cyst of a species whose larva is that long.
  const spans: [number, number][][] = [[[10, 15]], [[180, 250]]];
  assert.equal(lengthWeight(spans, measured(200), [1, 0]), 0.02);
  assert.equal(lengthWeight(spans, measured(200), [0, 1]), 1);
});

test('ticked features move the ranking, and only useful ones are asked', () => {
  const m = meta([cls('a', { features: ['有卵蓋', '含幼蟲'] }), cls('b', { features: ['無卵蓋', '含幼蟲'] }), cls('c', { kind: 'other', species: null })]);
  assert.deepEqual(askFeatures([0.6, 0.4, 0], m).sort(), ['有卵蓋', '無卵蓋'].sort());
  assert.equal(rank([0.6, 0.4, 0], m, { features: ['無卵蓋'] }).candidates[0].cls.key, 'b');
  assert.equal(rank([0.6, 0.4, 0], m, { features: ['含幼蟲'] }).candidates[0].cls.key, 'a');
  assert.ok(rank([0.9, 0.1, 0], m, { features: ['無卵蓋'] }).candidates.find(c => c.cls.key === 'a')!.similarity > 0.3);
});

test('blood cells and debris are never given a parasite name', () => {
  const m = meta([cls('ring'), cls('cells', { kind: 'other', species: null }), cls('dirt', { kind: 'other', species: null })]);
  assert.equal(rank([0.05, 0.95, 0], m).verdict, 'none');
  assert.equal(rank([0.4, 0.3, 0.3], m).verdict, 'none');
  assert.equal(rank([0.8, 0.1, 0.1], m).verdict, 'match');
});

test('evidence lists only features the model reads reliably', () => {
  const m = meta([cls('a')]);
  assert.deepEqual(readFeatures(cls('a', { features: ['有卵蓋', '有肩', '含幼蟲'] }), [0.7, 0.2, 0.99], m), { seen: ['有卵蓋'], unclear: ['有肩', '含幼蟲'] });
  assert.deepEqual(readFeatures(cls('a', { features: ['有卵蓋', '有肩'], byStage: [['有肩']] }), [0.7, 0.2, 0], m, 0), { seen: [], unclear: ['有肩'] });
  assert.deepEqual(readFeatures(cls('b'), [0.9, 0.9, 0.9], m), { seen: [], unclear: [] });
});

test('group is reported when species are split inside it', () => {
  const m = meta([cls('a', { group: '瘧原蟲' }), cls('b', { group: '瘧原蟲' }), cls('c')]);
  assert.equal(rank([0.4, 0.4, 0.2], m).group?.name, '瘧原蟲');
  assert.equal(rank([0.3, 0.2, 0.5], m).group, null);
});

test('peaks are the highest cells, kept apart', () => {
  const map = new Array(100).fill(0);
  map[0] = 0.9; map[1] = 0.8; map[55] = 0.7;
  assert.deepEqual(peaks(map, 10, 3).map(p => [p.row, p.col]), [[0, 0], [5, 5]]);
  assert.deepEqual(peaks(new Array(4).fill(0), 2, 3), []);
});

test('centreOf follows the strongest cells', () => {
  const cells = new Array(16).fill(0); // 4 × 4 grid, one class
  assert.deepEqual(centreOf(cells, 0, 1), { x: 0.5, y: 0.5 });
  cells[3] = 5;
  assert.deepEqual(centreOf(cells, 0, 1), { x: 0.875, y: 0.125 });
});

test('percent never claims certainty', () => {
  assert.equal(percent(1), '99%');
  assert.equal(percent(0.874), '87%');
  assert.equal(percent(0.001), '<1%');
});

test('shipped model files agree with each other and cover every species page', () => {
  const dir = new URL('../public/models/identify/', import.meta.url);
  const read = (f: string) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const m = read('meta.json') as IdentifyMeta, refs = read('refs.json');
  const vectors = statSync(new URL('refs.bin', dir)).size;
  assert.equal(vectors % refs.cls.length, 0);
  assert.ok(refs.cls.every((c: number) => c >= 0 && c < m.classes.length));
  const bank = new Set(JSON.parse(readFileSync(new URL('../content/learn/bank.json', import.meta.url), 'utf8')).map((p: { file: string }) => p.file));
  for (const [i, file, credit] of refs.photos) {
    assert.ok(i < refs.cls.length && refs.credits[credit]);
    assert.ok(file.startsWith('ref/') ? existsSync(new URL(file, dir)) : bank.has(file), file);
  }
  const pages = JSON.parse(readFileSync(new URL('../content/learn/index.json', import.meta.url), 'utf8')).species.map((s: { id: string }) => s.id);
  const covered = new Set(m.classes.map(c => c.species));
  assert.deepEqual(pages.filter((id: string) => !covered.has(id)), []);
  for (const c of m.classes) if (c.species) assert.ok(pages.includes(c.species), c.key);
});

test('finder grid gives the local peak with its shift and size', () => {
  const grid = new Float32Array(4 * 4 * 4).fill(-9);
  const put = (r: number, c: number, v: number[]) => v.forEach((x, i) => { grid[(r * 4 + c) * 4 + i] = x; });
  put(1, 2, [2, 0.25, -0.5, Math.log(2)]); put(1, 1, [1, 0, 0, 0]);
  const [box, ...rest] = boxesFrom(grid, 4, 0.2);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(box.x - 44) < 1e-3 && Math.abs(box.y - 16) < 1e-3 && Math.abs(box.size - 100) < 1e-3);
});

const scene = (w: number, h: number, bright: (x: number, y: number) => boolean) => Array.from({ length: w * h }, (_, i) => bright(i % w, Math.floor(i / w)) ? 200 + (i * 7) % 30 : 5 + i % 9);

test('eyepiece field is found whole, cut off, and with glare beside it', () => {
  const near = (f: ReturnType<typeof fieldCircle>, x: number, y: number, r: number) => assert.ok(f && Math.hypot(f.x - x, f.y - y) < 3 && Math.abs(f.radius - r) < 3, JSON.stringify(f));
  near(fieldCircle(scene(200, 256, (x, y) => Math.hypot(x - 105, y - 120) < 80), 200, 256), 105, 120, 80);
  near(fieldCircle(scene(256, 192, (x, y) => Math.hypot(x - 128, y - 96) < 115), 256, 192), 128, 96, 115);
  near(fieldCircle(scene(256, 256, (x, y) => Math.hypot(x - 140, y - 120) < 90 || (x < 40 && y > 200)), 256, 256), 140, 120, 90);
});

test('photos without an eyepiece edge have no field', () => {
  assert.equal(fieldCircle(scene(200, 200, () => true), 200, 200), null);
  assert.equal(fieldCircle(scene(200, 200, x => x > 60), 200, 200), null);
});

const picture = (w: number, h: number, colour: (x: number, y: number) => [number, number, number]) => Array.from({ length: w * h }, (_, i) => colour(i % w, Math.floor(i / w))).flat();

test('the black surround of an eyepiece is told from the field', () => {
  const s = blackSurround(picture(96, 96, (x, y) => Math.hypot(x - 50, y - 46) < 36 ? (Math.hypot(x - 50, y - 46) < 8 ? [20, 10, 30] : [230, 210, 200]) : [6, 5, 4]), 96, 96);
  assert.ok(s && Math.abs(s.box.left - 14) <= 2 && Math.abs(s.box.right - 86) <= 2 && Math.abs(s.box.top - 10) <= 2 && Math.abs(s.box.bottom - 82) <= 2, JSON.stringify(s?.box));
  assert.deepEqual(s.background, [230, 210, 200]);
  assert.equal(s.keep[0], 0);
  assert.equal(s.keep[46 * 96 + 50], 1, 'a dark worm inside the field stays');
});

test('a dark worm that reaches the black edge is not cut out of the field', () => {
  const s = blackSurround(picture(96, 96, (x, y) => Math.hypot(x - 48, y - 48) < 40 && !(Math.abs(y - 48) < 7 && x > 20) ? [230, 210, 200] : [6, 5, 4]), 96, 96);
  assert.ok(s);
  assert.equal(s.keep[48 * 96 + 60], 1, 'the worm');
  assert.equal(s.keep[0], 0, 'the surround');
});

test('pictures without a black surround are left alone', () => {
  assert.equal(blackSurround(picture(96, 96, () => [200, 200, 200]), 96, 96), null);
  assert.equal(blackSurround(picture(96, 96, (x, y) => Math.hypot(x - 48, y - 48) < 20 ? [10, 10, 10] : [200, 200, 200]), 96, 96), null, 'dark target in the middle');
  assert.equal(blackSurround(picture(96, 96, () => [5, 5, 5]), 96, 96), null);
});

test('length range follows from the field and the objective', () => {
  assert.deepEqual(lengthInField(50, { radius: 500 }, 100).map(Math.round), [5, 12]);
  assert.deepEqual(lengthInField(50, { radius: 500 }, 40).map(Math.round), [11, 29]);
});

test('a target is read without asking only when it stands out', () => {
  assert.ok(standsOut([{ rank: 0.8 }, { rank: 0.2 }]));
  assert.ok(!standsOut([{ rank: 0.8 }, { rank: 0.7 }]));
  assert.ok(!standsOut([{ rank: 0.3 }]) && !standsOut([]));
});

test('框到的目標沒把握時，會和整個視野一起判斷', () => {
  assert.deepEqual(withView([0.5, 0.4, 0.1], [0, 0.8, 0.2], 0.82).map(v => +v.toFixed(2)), [0.25, 0.6, 0.15]);
  const sure = [0.9, 0.05, 0.03, 0.02];
  assert.equal(withView(sure, [0.2, 0.5, 0.2, 0.1], 0.82), sure); // the view does not disagree: the sure name stands
  assert.notEqual(withView(sure, [0.01, 0.4, 0.3, 0.29], 0.82), sure); // the view sees something else altogether
});
