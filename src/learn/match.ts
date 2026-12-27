// Links the exam question bank (free-text answers such as "布氏錐蟲 Trypanosoma brucei")
// to species pages of the learning zone, using the same name parsing as the grader.
import { normalizeChinese, parseParasiteNames, stripStageWords } from '../lib/grading';
import type { LearnIndex, SpeciesSummary } from './types';

interface Entry { id: string; binomials: Set<string>; genera: Set<string>; zh: Set<string>; zhRaw: string[] }

const onlyCjk = (s: string) => s.replace(/[^一-龥]/g, '');

function binomialKeys(name: string): string[] {
  const words = name.toLowerCase().replace(/[()（）]/g, ' ').replace(/ü/g, 'u').match(/[a-z]+\.?/g) || [];
  if (words.length < 2) return [];
  const [g, s] = words;
  if (/^spp?\.?$/.test(s)) return [];
  const genus = g.replace('.', '');
  return [`${genus} ${s.replace('.', '')}`, `${genus[0]} ${s.replace('.', '')}`];
}

let cached: { version: string; entries: Entry[]; answers: Map<string, string | null> } | null = null;

function build(index: LearnIndex): Entry[] {
  return index.species.map((sp: SpeciesSummary) => {
    const names = [sp.latin, sp.zh, ...sp.aliases];
    const binomials = new Set<string>();
    const genera = new Set<string>();
    const zh = new Set<string>();
    const zhRaw: string[] = [];
    for (const n of names) {
      binomialKeys(n).forEach(k => binomials.add(k));
      const latin = n.match(/^[A-Z][a-z]+/);
      // "Schistosoma spp.", or a name that is one Latin word (Tabanidae, Demodex)
      if (latin && (/\bspp?\.?$/.test(n) || latin[0] === n)) genera.add(latin[0].toLowerCase());
      const c = onlyCjk(n);
      if (c.length >= 2) { zh.add(normalizeChinese(c)); zhRaw.push(c); }
    }
    return { id: sp.id, binomials, genera, zh, zhRaw };
  });
}

function entries(index: LearnIndex) {
  if (!cached || cached.version !== index.version) cached = { version: index.version, entries: build(index), answers: new Map() };
  return cached;
}

/** Species id for an exam answer, or null when no species page matches. */
export function matchSpecies(answer: string, index: LearnIndex): string | null {
  if (!answer) return null;
  // The bank has thousands of photos but only a few hundred different answers
  const { entries: list, answers } = entries(index);
  let id = answers.get(answer);
  if (id === undefined) answers.set(answer, id = findSpecies(answer, list));
  return id;
}

function findSpecies(answer: string, list: Entry[]): string | null {
  const { chineseName, scientificName } = parseParasiteNames(answer);
  const sci = scientificName.toLowerCase().replace(/\./g, '').replace(/ü/g, 'u');
  if (sci) {
    const parts = sci.split(/\s+/);
    if (parts.length >= 2) {
      const key = `${parts[0]} ${parts[1]}`;
      const hit = list.find(e => e.binomials.has(key));
      if (hit) return hit.id;
    } else if (parts[0]) {
      const hit = list.find(e => e.genera.has(parts[0])) || list.find(e => [...e.binomials].some(b => b.startsWith(parts[0] + ' ')));
      if (hit) return hit.id;
    }
  }
  const zhAll = onlyCjk(stripStageWords(answer));
  const zhName = normalizeChinese(chineseName || zhAll);
  const exact = zhName ? list.find(e => e.zh.has(zhName)) : undefined;
  if (exact) return exact.id;
  // The same epithet under another genus name (an older or newer synonym). Only after the Chinese
  // name: Spirometra mansoni and Schistosoma mansoni both shorten to "s mansoni".
  const [genus, epithet] = sci.split(/\s+/);
  const synonym = epithet ? list.find(e => e.binomials.has(`${genus[0]} ${epithet}`)) : undefined;
  if (synonym) return synonym.id;
  if (zhAll) {
    // longest alias contained in the answer ("中華肝吸蟲卵" contains "中華肝吸蟲")
    let best: { id: string; len: number } | null = null;
    for (const e of list) for (const raw of e.zhRaw) {
      if (raw.length >= 3 && zhAll.includes(raw) && (!best || raw.length > best.len)) best = { id: e.id, len: raw.length };
    }
    if (best) return best.id;
  }
  return null;
}
