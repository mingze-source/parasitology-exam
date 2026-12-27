import type { Question } from '../types';

// What the real 跑考 asks: about 90% parasites (adults, eggs, vectors), 9% intermediate hosts,
// and hardly anything else (blood cells, artefacts, stains).
const HOST_SHARE = 0.09;
const OTHER_SHARE = 0.02;
const PARASITES = new Set(['原蟲', '吸蟲', '絛蟲', '線蟲', '節肢動物']);

const groupOf = (q: Question) => (PARASITES.has(q.category) ? 'parasite' : q.category === '中間宿主' ? 'host' : 'other');

/**
 * Takes `limit` questions from `pool` in the proportions of the real exam: 45 / 4 / 1 of 50.
 * Earlier questions in the pool go first within their group; a group that runs out is topped up from the rest.
 */
export function pickExamMix(pool: Question[], limit: number): Question[] {
  const host = Math.floor(limit * HOST_SHARE);
  const other = Math.floor(limit * OTHER_SHARE);
  const quota = { parasite: limit - host - other, host, other };
  const taken: Question[] = [], left: Question[] = [];
  for (const q of pool) {
    const group = groupOf(q);
    if (quota[group] > 0) { quota[group]--; taken.push(q); } else left.push(q);
  }
  return [...taken, ...left].slice(0, limit);
}
