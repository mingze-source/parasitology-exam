import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'content/learn');
const files = [
  ...['index', 'questions', 'cards', 'compare', 'search'].map(n => `${n}.json`),
  ...['species', 'topics'].flatMap(d => readdirSync(join(root, d)).map(f => `${d}/${f}`)),
].filter(f => f.endsWith('.json'));

test('the learning zone names no course file as the source of its text', () => {
  for (const f of files) {
    const found = readFileSync(join(root, f), 'utf8').match(/.{0,20}(?:課堂|投影片|講義|冊[一二三四]|速記表|\.pdf"|\.ppt").{0,20}/);
    assert.equal(found, null, `${f}: ${found?.[0]}`);
  }
});

test('photo sources are still there', () => {
  const text = files.filter(f => f.startsWith('species/')).map(f => readFileSync(join(root, f), 'utf8')).join('');
  for (const s of ['衛生福利部疾病管制署', 'CDC DPDx', 'iNaturalist', 'Wikimedia Commons', 'PubMed Central']) assert.ok(text.includes(s), s);
});

test('every chapter has key points that link to its own pages', () => {
  const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));
  const pages = new Set([...index.topics.map((t: any) => `t/${t.id}`), ...index.species.map((x: any) => `s/${x.id}`)]);
  for (const u of index.units) {
    assert.ok(u.points?.length >= 5, `${u.id} has no key points`);
    for (const p of u.points) assert.ok(pages.has(p.page) && p.runs.length, `${u.id}: ${p.label}`);
  }
});

test('every heading has text under it', () => {
  const text = (b: any): string => [...(b.runs || []), ...(b.title || []), ...(b.rows || []).flat(2)].map((r: any) => r?.t || '').join('') + (b.blocks || []).map(text).join('');
  for (const f of files.filter(f => f.includes('/'))) {
    const doc = JSON.parse(readFileSync(join(root, f), 'utf8'));
    for (const p of doc.parts) {
      assert.ok(p.blocks.some((b: any) => b.type === 'figure' || text(b).trim().length > 5), `${f}: ${p.title} is empty`);
      assert.ok(!/相關國考題：|見第 ?\d ?章/.test(p.blocks.map(text).join('')), `${f}: ${p.title} points to a chapter that is not on the site`);
    }
    if (!f.startsWith('species/')) continue;
    assert.ok(Object.keys(doc.quick).length, `${f}: no 速覽 card`);
    const { chains, scenes } = doc.lifecycle;
    assert.ok(chains.length, `${f}: 生活史 is empty`);
    assert.deepEqual(scenes.map((s: any) => s.steps.length), chains.map((c: string[]) => c.length), `${f}: a step has no picture`);
    for (const s of scenes.flatMap((x: any) => x.steps)) for (const n of [`life-${s.pic}`, s.stage && `stage-${s.stage}`].filter(Boolean)) assert.ok(existsSync(new URL(`../src/assets/life/${n}.webp`, import.meta.url)), `${f}: ${n} is not drawn`);
  }
});

test('the drawings of 形態辨識 are all there', () => {
  const art = (n: string) => existsSync(new URL(`../src/assets/morph/${n}.webp`, import.meta.url));
  let count = 0;
  for (const f of files.filter(f => f.includes('/'))) {
    const doc = JSON.parse(readFileSync(join(root, f), 'utf8'));
    for (const p of doc.parts) for (const b of p.blocks) {
      if (b.type === 'drawing') {
        count++;
        assert.ok(art(b.pic) && b.labels.length, `${f}: ${b.pic}`);
        for (const [x, y] of b.labels) assert.ok(Math.abs(x) <= b.w / 2 && Math.abs(y) <= b.h / 2, `${f}: a label of ${b.pic} points outside the picture`);
      }
      if (b.type === 'drawings') for (const i of b.items) assert.ok(art(i.pic) && i.text, `${f}: ${i.pic}`);
      // the cards with key points were written to go with a picture
      if (b.type === 'callout' && b.card && !p.shared && f.startsWith('species/')) assert.ok(p.blocks.some((x: any) => x.type === 'drawing') || p.title === '鏡檢辨識', `${f}: ${p.title} has no drawing`);
    }
  }
  assert.ok(count >= 100, `only ${count} drawings`);
});

test('predicted questions: every option is explained and the answers are spread over A-D', () => {
  const { questions } = JSON.parse(readFileSync(join(root, 'questions.json'), 'utf8'));
  const predicted = questions.filter((q: any) => q.kind === 'predicted');
  const count: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const q of predicted) {
    assert.deepEqual(q.options.map((o: any) => o.key), ['A', 'B', 'C', 'D'], q.id);
    assert.ok(q.options.every((o: any) => o.explain), q.id);
    count[q.answer[0]]++;
  }
  for (const [k, n] of Object.entries(count)) assert.ok(n > predicted.length * 0.2, `${k}: ${n}`);
});

test('corrected wording stays corrected', () => {
  for (const f of files) {
    const found = readFileSync(join(root, f), 'utf8').match(/.{0,20}(?:再燃|再發（|（再發）|休眠子|亞洲牛肉|荸荳|惡12|S(?:chistosoma|\.) japonica|\d 對、牛).{0,20}/);
    assert.equal(found, null, `${f}: ${found?.[0]}`);
  }
});
