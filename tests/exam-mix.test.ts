import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pickExamMix } from '../src/lib/examMix.ts';

const make = (category: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${category}${i}`, category })) as any[];
const count = (qs: any[]) => ({ host: qs.filter(q => q.category === '中間宿主').length, other: qs.filter(q => q.category === '混淆物質').length, all: qs.length });

test('the standard exam has 45 parasites, 4 intermediate hosts and 1 other', () => {
  const pool = [...make('混淆物質', 60), ...make('中間宿主', 11), ...make('線蟲', 60), ...make('原蟲', 60)];
  assert.deepEqual(count(pickExamMix(pool, 50)), { host: 4, other: 1, all: 50 });
});

test('a small bank still fills the exam', () => {
  assert.equal(pickExamMix([...make('線蟲', 10), ...make('混淆物質', 60)], 50).length, 50);
  assert.equal(pickExamMix(make('線蟲', 10), 50).length, 10);
});

test('the real bank has enough different parasites', () => {
  const bank = JSON.parse(readFileSync('content/learn/bank.json', 'utf8'));
  const one = [...new Map(bank.map((q: any) => [q.answer, q])).values()] as any[];
  assert.deepEqual(['中間宿主'].map(c => pickExamMix(one, 50).filter(q => q.category === c).length), [4]);
  assert.equal(pickExamMix(one, 50).filter(q => ['原蟲', '吸蟲', '絛蟲', '線蟲', '節肢動物'].includes(q.category)).length, 45);
});

test('the security policy allows exactly the inline scripts of index.html', () => {
  const html = readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
  const csp = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.flatMap((h: any) => h.headers).find((h: any) => h.key === 'Content-Security-Policy').value as string;
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  assert.deepEqual([...csp.matchAll(/'sha256-[^']+'/g)].map(m => m[0]).sort(), inline.sort(), 'index.html changed: put these hashes in vercel.json');
  assert.equal(/<[^>]+\son\w+=/.test(html.replace(/<script>[\s\S]*?<\/script>/g, '')), false, 'inline event handlers are blocked');
});
