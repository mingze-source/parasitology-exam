// Scoring rules for photo identification. No DOM or model code here, so tests can run them directly.
export type Specimen = 'stool' | 'blood' | 'tissue' | 'genital' | 'worm' | 'arthropod';
export interface IdentifyClass {
  key: string; zh: string; latin: string;
  /** species page id, or null for look-alikes and classes without a page */
  species: string | null;
  group: string; kind: 'parasite' | 'other';
  specimens: Specimen[];
  /** published length ranges in µm by life stage, in the order of IdentifyMeta.stages; empty where nothing is known */
  spans: [number, number][][];
  /** visible features from the study notes, over all life stages */
  features: string[];
  /** the same features split by life stage, in the order of IdentifyMeta.stages */
  byStage: string[][];
  /** training photos; then held-out photos tested, and how many had the right name first / in the first three */
  photos: number; tested: number; top1: number; top3: number;
}
export interface IdentifyMeta {
  version: string; input: number; temperature: number;
  /** from `sure` the name is given as the answer, from `likely` as the probable one; below `unsure` no name is given */
  sure: number; likely: number; unsure: number;
  /** least finder score for a square to be read at all */
  finder: number;
  /** classes trained on fewer photos than this are only ever listed as candidates */
  fewPhotos: number;
  /** cosine to the closest reference photo; below this the photo looks like nothing in the library */
  minCosine: number;
  /** shares over parasite photos; sureAccuracy is the hit rate when the verdict is "match", sureShare how often that happens; likelyAccuracy and likelyShare the same for "likely" */
  overall: { top1: number; top3: number; tested: number; sureAccuracy: number; sureShare: number; likelyAccuracy: number; likelyShare: number };
  /** names behind the model's `attr` output; `ok` marks those it reads reliably on held-out photos, at `at` or above */
  features: { name: string; ok: boolean; at: number }[];
  /** life stages, in the order of the model's `stage` output */
  stages: string[];
  classes: IdentifyClass[];
}
export interface Candidate { cls: IdentifyClass; index: number; similarity: number }
/** `none`: the photo shows blood cells, debris or something else that is not a parasite. */
export type Verdict = 'match' | 'likely' | 'candidates' | 'unknown' | 'none';
/** `wholeWorm`: the photo shows an adult worm, whose outline alone does not settle the species. `scarce`: the first name has too few training photos to be given as an answer. */
export interface IdentifyResult { verdict: Verdict; candidates: Candidate[]; group: { name: string; similarity: number } | null; wholeWorm: boolean; scarce: boolean }

export function softmax(logits: ArrayLike<number>, temperature = 1): number[] {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i]);
  const e = Array.from(logits, v => Math.exp((v - max) / temperature));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / sum);
}

/** Mean of several photos (or views) of the same specimen. */
export function average(rows: number[][]): number[] {
  return rows[0].map((_, i) => rows.reduce((a, r) => a + r[i], 0) / rows.length);
}

/** How well a length somewhere between `lo` and `hi` µm fits published ranges: 1 when they overlap, falling off with the gap. */
function fit(ranges: [number, number][], lo: number, hi: number): number {
  const gap = Math.min(...ranges.map(([a, b]) => Math.max(0, Math.log(a / hi), Math.log(lo / b))));
  return Math.max(Math.exp(-((gap / 0.2) ** 2)), 0.02);
}

/** Weight of a class for a length between `lo` and `hi` µm, judged by the range of each life stage the photo may show. */
export function lengthWeight(spans: [number, number][][], [lo, hi]: [number, number], stage: number[] = []): number {
  const any = spans.flat();
  if (!any.length) return 1;
  const seen = stage.reduce((a, b) => a + b, 0);
  return seen ? stage.reduce((a, p, i) => a + p * fit(spans[i]?.length ? spans[i] : any, lo, hi), 0) / seen : fit(any, lo, hi);
}
/** A length read off a micrometer is right to about 15 %. */
export const measured = (um: number): [number, number] => [um * 0.85, um * 1.15];

/** What a ticked feature leaves of a class that does not have it. Not zero: people misread features too. */
const WITHOUT_FEATURE = 0.15;

/** Features worth asking about: those that split the current candidates most evenly. */
export function askFeatures(probs: number[], meta: IdentifyMeta, count = 8): string[] {
  const top = meta.classes.map((c, i) => ({ c, p: probs[i] })).filter(x => x.c.kind === 'parasite').sort((a, b) => b.p - a.p).slice(0, 6);
  const total = top.reduce((a, x) => a + x.p, 0) || 1;
  const names = [...new Set(top.flatMap(x => x.c.features))];
  return names.map(name => {
    const share = top.reduce((a, x) => a + (x.c.features.includes(name) ? x.p : 0), 0) / total;
    return { name, split: Math.min(share, 1 - share), share };
  }).filter(f => f.share < 0.999).sort((a, b) => b.split - a.split).slice(0, count).map(f => f.name);
}

/**
 * Features of a class that the model reads in the photo, clearest first, and those it cannot confirm.
 * With a known life stage only that stage's features count: nobody should look for an egg cap on an adult.
 */
export function readFeatures(cls: IdentifyClass, attr: number[], meta: IdentifyMeta, stage = -1): { seen: string[]; unclear: string[] } {
  const wanted = cls.byStage[stage]?.length ? cls.byStage[stage] : cls.features;
  const known = meta.features.map((f, i) => ({ ...f, p: attr[i] ?? 0 })).filter(f => wanted.includes(f.name));
  return {
    seen: known.filter(f => f.ok && f.p >= f.at).sort((a, b) => b.p - a.p).map(f => f.name),
    unclear: known.filter(f => !f.ok || f.p < f.at).map(f => f.name),
  };
}

/** What to look for to tell two classes apart at the life stage in view: features listed for one and not for the other. */
export function tellApart(a: IdentifyClass, b: IdentifyClass, stage = -1): { a: string[]; b: string[] } {
  const at = (c: IdentifyClass) => c.byStage[stage]?.length ? c.byStage[stage] : c.features;
  return { a: at(a).filter(f => !b.features.includes(f)).slice(0, 5), b: at(b).filter(f => !a.features.includes(f)).slice(0, 5) };
}

export function rank(probs: number[], meta: IdentifyMeta, opts: { specimen?: Specimen | null; length?: [number, number] | null; stage?: number[]; features?: string[]; cosine?: number } = {}): IdentifyResult {
  const weighted = probs.map((p, i) => {
    const c = meta.classes[i];
    // Look-alikes stay in: dropping them would force a parasite name onto debris.
    if (opts.specimen && c.kind === 'parasite' && !c.specimens.includes(opts.specimen)) return 0;
    const missing = (opts.features || []).filter(f => !c.features.includes(f)).length;
    // Published lengths are of eggs, cysts and cells; they say nothing about a whole worm.
    return p * (opts.length && opts.specimen !== 'worm' ? lengthWeight(c.spans, opts.length, opts.stage) : 1) * WITHOUT_FEATURE ** missing;
  });
  const sum = weighted.reduce((a, b) => a + b, 0) || 1;
  const all = weighted.map((w, index) => ({ cls: meta.classes[index], index, similarity: w / sum })).sort((a, b) => b.similarity - a.similarity);
  const groups = new Map<string, number>();
  for (const c of all) if (c.cls.kind === 'parasite') groups.set(c.cls.group, (groups.get(c.cls.group) || 0) + c.similarity);
  const top = [...groups].sort((a, b) => b[1] - a[1])[0];
  const far = opts.cosine !== undefined && opts.cosine < meta.minCosine;
  const other = all.reduce((a, c) => a + (c.cls.kind === 'other' ? c.similarity : 0), 0);
  // Held-out adult worms named above `sure` were right 65 % of the time, against 95 % for everything else: roundworms and proglottids look alike.
  const wholeWorm = all[0].cls.specimens.includes('worm') && (opts.specimen === 'worm' || (opts.stage?.[meta.stages.indexOf('成蟲')] ?? 0) >= 0.5);
  const scarce = all[0].cls.kind === 'parasite' && all[0].cls.photos < meta.fewPhotos;
  const verdict: Verdict = other >= 0.5 ? 'none' : far || all[0].similarity < meta.unsure ? 'unknown'
    : wholeWorm || scarce || all[0].similarity < meta.likely ? 'candidates'
    // What a person ticks may reorder the names, but it is their reading: only the photo itself can make the answer sure.
    : all[0].similarity >= meta.sure && (!opts.features?.length || rank(probs, meta, { ...opts, features: [] }).verdict === 'match') ? 'match' : 'likely';
  return { verdict, candidates: all.slice(0, 5).filter((c, i) => i < 3 || c.similarity >= 0.01), group: top && top[1] >= 0.6 ? { name: top[0], similarity: top[1] } : null, wholeWorm, scarce };
}

/** A square inside a photo, in photo pixels. */
export interface Square { x: number; y: number; size: number }

/** The `count` highest cells of a score map, keeping them at least four cells apart. */
export function peaks(scores: number[], cols: number, count: number): { row: number; col: number; score: number }[] {
  const left = [...scores], out: { row: number; col: number; score: number }[] = [];
  while (out.length < count) {
    const at = left.reduce((b, v, i) => v > left[b] ? i : b, 0), score = left[at];
    if (!(score > 0)) break;
    const row = Math.floor(at / cols), col = at % cols;
    out.push({ row, col, score });
    left.forEach((_, i) => { if (Math.abs(Math.floor(i / cols) - row) < 4 && Math.abs(i % cols - col) < 4) left[i] = 0; });
  }
  return out;
}

/**
 * Reads the finder's grid (score, x shift, y shift, log size per 16-pixel cell) and keeps the local peaks.
 * Middle and side are in pixels of the picture that was read.
 */
export function boxesFrom(grid: ArrayLike<number>, cols: number, least: number): { x: number; y: number; size: number; score: number }[] {
  const rows = grid.length / 4 / cols;
  const at = (r: number, c: number) => r < 0 || c < 0 || r >= rows || c >= cols ? -Infinity : grid[(r * cols + c) * 4];
  const out: { x: number; y: number; size: number; score: number }[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v = at(r, c), score = 1 / (1 + Math.exp(-v)), i = (r * cols + c) * 4;
    if (score < least || [-1, 0, 1].some(a => [-1, 0, 1].some(b => at(r + a, c + b) > v))) continue;
    out.push({ x: (c + 0.5 + grid[i + 1]) * 16, y: (r + 0.5 + grid[i + 2]) * 16, size: 50 * Math.exp(Math.max(-1.6, Math.min(1.6, grid[i + 3]))), score });
  }
  return out;
}

/** Drops squares whose middle lies inside a better one. */
export function distinct<T extends Square>(list: T[]): T[] {
  return list.filter((f, i) => !list.slice(0, i).some(o => {
    const reach = Math.max(f.size, o.size) / 2;
    return Math.abs(f.x + f.size / 2 - o.x - o.size / 2) < reach && Math.abs(f.y + f.size / 2 - o.y - o.size / 2) < reach;
  }));
}

/** Middle of the strongest cells of a class in an n × n grid, as fractions of the square (0.5, 0.5 = centre). */
export function centreOf(cells: ArrayLike<number>, cls: number, count: number): { x: number; y: number } {
  const n = Math.round(Math.sqrt(cells.length / count));
  const v = Array.from({ length: n * n }, (_, i) => cells[i * count + cls]);
  const cut = (Math.max(...v) + v.reduce((a, b) => a + b, 0) / v.length) / 2;
  let x = 0, y = 0, sum = 0;
  v.forEach((s, i) => { const w = Math.max(0, s - cut); x += w * (i % n + 0.5); y += w * (Math.floor(i / n) + 0.5); sum += w; });
  return sum ? { x: x / sum / n, y: y / sum / n } : { x: 0.5, y: 0.5 };
}

/** "87%", "<1%"; never shows 100% because the model is never certain. */
/**
 * What a target is, judged together with the view it lies in. A frame found by the program often holds only part of a worm,
 * so half the say goes to the whole view. A sure name stands by itself, unless the whole view has other ideas altogether.
 */
export function withView(target: number[], view: number[], sure: number): number[] {
  const best = target.indexOf(Math.max(...target));
  if (target[best] >= sure && view.filter(v => v > view[best]).length < 3) return target;
  return average([target, view]);
}

export function percent(v: number): string {
  if (v < 0.01) return '<1%';
  return `${Math.min(99, Math.round(v * 100))}%`;
}

/** The bright round field of an eyepiece in a photo, in pixels of that photo. */
export interface Field { x: number; y: number; radius: number }

/**
 * Finds the eyepiece field: walks in from the edge along many directions, takes the first lasting step from dark to bright,
 * and fits a circle that most of those steps agree on. Null when the photo has no dark surround to measure against.
 */
export function fieldCircle(gray: ArrayLike<number>, width: number, height: number): Field | null {
  const sorted = Array.from(gray).sort((a, b) => a - b);
  const bright = sorted[Math.floor(sorted.length * 0.8)], limit = bright * 0.4;
  if (bright < 40 || sorted[Math.floor(sorted.length * 0.03)] > bright * 0.3) return null;
  let cx = 0, cy = 0, n = 0;
  for (let i = 0; i < gray.length; i++) if (gray[i] > limit) { cx += i % width; cy += Math.floor(i / width); n++; }
  cx /= n; cy /= n;
  const RAYS = 180, RUN = 5, edge: { x: number; y: number }[] = [];
  for (let k = 0; k < RAYS; k++) {
    const dx = Math.cos(k / RAYS * 2 * Math.PI), dy = Math.sin(k / RAYS * 2 * Math.PI);
    let far = 0;
    while (cx + dx * (far + 1) >= 0 && cx + dx * (far + 1) < width && cy + dy * (far + 1) >= 0 && cy + dy * (far + 1) < height) far++;
    const at = (r: number) => gray[Math.floor(cy + dy * r) * width + Math.floor(cx + dx * r)];
    for (let r = far, run = 0; r > 0; r--) {
      run = at(r) > limit ? run + 1 : 0;
      if (run < RUN) continue;
      const out = r + RUN - 1;
      if (out < far - 1) edge.push({ x: cx + dx * out, y: cy + dy * out }); // bright right up to the border tells nothing
      break;
    }
  }
  if (edge.length < RAYS * 0.3) return null;
  let best: { f: Field; near: { x: number; y: number }[] } | null = null;
  const agree = (f: Field) => edge.filter(p => Math.abs(Math.hypot(p.x - f.x, p.y - f.y) - f.radius) < Math.max(1.5, f.radius * 0.02));
  for (let i = 0; i < edge.length; i += 2) for (const gap of [0.2, 0.33]) {
    const f = through(edge[i], edge[Math.floor(i + edge.length * gap) % edge.length], edge[Math.floor(i + edge.length * gap * 2) % edge.length]);
    if (!f || f.radius < Math.min(width, height) * 0.2 || f.radius > Math.max(width, height) * 1.5) continue;
    const near = agree(f);
    if (!best || near.length > best.near.length) best = { f, near };
  }
  return best && best.near.length >= Math.max(RAYS * 0.3, edge.length * 0.6) ? best.f : null;
}

function through(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): Field | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-6) return null;
  const s = (p: { x: number; y: number }) => p.x * p.x + p.y * p.y;
  const x = (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / d, y = (s(a) * (c.x - b.x) + s(b) * (a.x - c.x) + s(c) * (b.x - a.x)) / d;
  return { x, y, radius: Math.hypot(a.x - x, a.y - y) };
}

/** `keep`: 1 inside the bright field, 0 in the black surround, one value per pixel. `box`: the field's extent in pixels. */
export interface Surround { keep: Uint8Array; box: { left: number; top: number; right: number; bottom: number }; background: [number, number, number] }

/**
 * Narrows `outside` to what lies beyond the hull of the largest bright part. The field is round, so a dark worm that
 * touches its black edge is still inside the hull, and stray light beyond the eyepiece is not.
 */
function wholeField(outside: Uint8Array, width: number, height: number): void {
  const seen = Uint8Array.from(outside);
  let field: number[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    const part = [start];
    seen[start] = 1;
    for (let n = 0; n < part.length; n++) {
      const x = part[n] % width, i = part[n];
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j >= 0 && j < seen.length && !seen[j]) { seen[j] = 1; part.push(j); }
      }
    }
    if (part.length > field.length) field = part;
  }
  const points = field.map(i => [i % width, Math.floor(i / width)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (list: number[][]) => {
    const line: number[][] = [];
    for (const p of list) {
      while (line.length > 1 && side(line[line.length - 2], line[line.length - 1], p) <= 0) line.pop();
      line.push(p);
    }
    return line.slice(0, -1);
  };
  const hull = [...half(points), ...half([...points].reverse())];
  if (hull.length < 3) return;
  for (let i = 0; i < outside.length; i++) {
    const p = [i % width, Math.floor(i / width)];
    outside[i] = hull.every((a, n) => side(a, hull[(n + 1) % hull.length], p) >= 0) ? 0 : 1;
  }
}

/**
 * The black surround an eyepiece leaves around the picture: dark pixels connected to the border. Null when there is hardly
 * any, or when nearly everything is dark. `rgb` holds a small copy of the picture, about 100 pixels wide.
 */
export function blackSurround(rgb: ArrayLike<number>, width: number, height: number): Surround | null {
  const count = width * height;
  const light = Float32Array.from({ length: count }, (_, i) => Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]));
  const limit = Math.max(32, Float32Array.from(light).sort()[Math.floor((count - 1) * 0.9)] * 0.3);
  const outside = new Uint8Array(count), queue: number[] = [];
  const reach = (x: number, y: number) => {
    const i = y * width + x;
    if (x >= 0 && x < width && y >= 0 && y < height && !outside[i] && light[i] <= limit) { outside[i] = 1; queue.push(i); }
  };
  for (let x = 0; x < width; x++) { reach(x, 0); reach(x, height - 1); }
  for (let y = 0; y < height; y++) { reach(0, y); reach(width - 1, y); }
  for (let n = 0; n < queue.length; n++) {
    const x = queue[n] % width, y = Math.floor(queue[n] / width);
    reach(x + 1, y); reach(x - 1, y); reach(x, y + 1); reach(x, y - 1);
  }
  if (queue.length < count * 0.04 || queue.length > count * 0.93) return null;
  wholeField(outside, width, height);
  const filled = (length: number, at: (n: number, k: number) => number, across: number) =>
    Array.from({ length }, (_, n) => n).filter(n => { let k = 0; for (let j = 0; j < across; j++) k += 1 - outside[at(n, j)]; return k > 2; });
  const rows = filled(height, (y, x) => y * width + x, width), cols = filled(width, (x, y) => y * width + x, height);
  if (!rows.length || !cols.length) return null;
  // The rim of the field is blurred and dim: leave out two more pixels.
  const keep = new Uint8Array(count), inside: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let clear = true;
    for (let dy = -2; dy <= 2 && clear; dy++) for (let dx = -2; dx <= 2; dx++) {
      const u = x + dx, v = y + dy;
      if (u >= 0 && u < width && v >= 0 && v < height && outside[v * width + u]) { clear = false; break; }
    }
    if (clear) { keep[y * width + x] = 1; inside.push(y * width + x); }
  }
  if (inside.length < 20) return null;
  const middle = (l: number[]) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  const bright = inside.sort((a, b) => light[a] - light[b]).slice(Math.floor(inside.length * 0.55));
  const background = [0, 1, 2].map(c => middle(bright.map(i => rgb[i * 3 + c]))) as [number, number, number];
  return { keep, box: { left: cols[0], top: rows[0], right: cols[cols.length - 1] + 1, bottom: rows[rows.length - 1] + 1 }, background };
}

/** Diameter of the field in mm on a 1× objective, printed on most teaching eyepieces as 10×/20. */
const FIELD_NUMBER = 20;
/**
 * Likely length in µm of something in a frame `size` pixels wide, judged by the field it lies in. A range, because frames
 * sit loosely around small targets (up to twice as wide, checked on 220 labelled phone photos) and field numbers differ.
 */
export function lengthInField(size: number, field: Pick<Field, 'radius'>, objective: number): [number, number] {
  const um = size / (field.radius * 2) * FIELD_NUMBER * 1000 / objective;
  return [um * 0.45, um * 1.15];
}

/** Whether the first target stands out enough to be read without asking which one is meant. */
export const standsOut = (list: { rank: number }[]) => list.length > 0 && list[0].rank >= 0.45 && (list.length < 2 || list[1].rank < list[0].rank * 0.6);

/** From this share on, the outside model's own estimate counts as fairly sure. */
export const FAIRLY_SURE = 75;
/** What the outside model said: its names without a hint, and how it ranked both sides' names when the two disagreed. */
export interface Opinion { parasite: boolean; first: string[]; compared: { ranking: string[]; sure: number } | null }
/** `both`: the two agree by themselves. `checked`: they differed, and one name held up against known photos. `open`: no name is good enough to be given as the answer. */
export interface Settled { key: string; level: 'both' | 'checked' | 'open'; from: 'site' | 'outside' | 'both' }

/** The names to weigh against each other when the two disagree, taken in turn from both sides; empty when there is nothing to weigh. */
export function toCompare(ours: string[], opinion: Pick<Opinion, 'parasite' | 'first'>): string[] {
  if (!ours.length || !opinion.first.length || (opinion.parasite && ours[0] === opinion.first[0])) return [];
  return [...new Set([0, 1, 2].flatMap(i => [ours[i], opinion.first[i]]).filter(Boolean))];
}

/** One answer out of two. `ours`: the site's parasite names, best first. `fits`: whether a name goes with the specimen the person chose. */
export function settle(ours: string[], opinion: Opinion, fits: (key: string) => boolean = () => true): Settled | null {
  // What it lists after saying that it sees no parasite is a forced guess.
  const ranking = opinion.parasite ? (opinion.compared?.ranking ?? opinion.first).filter(fits) : [];
  const key = ranking[0] ?? ours[0];
  if (!key) return null;
  const from = !opinion.first.includes(key) ? 'site' : ours.includes(key) ? 'both' : 'outside';
  if (!ranking.length) return { key, level: 'open', from };
  if (!opinion.compared) return { key, level: key === ours[0] && key === opinion.first[0] ? 'both' : 'open', from };
  return { key, level: key === opinion.compared.ranking[0] && opinion.compared.sure >= FAIRLY_SURE ? 'checked' : 'open', from };
}
