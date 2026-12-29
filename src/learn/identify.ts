// Runs the identification model in the browser. Photos never leave the device.
import type { WorkerReply } from './identify.worker';
import { average, blackSurround, boxesFrom, centreOf, distinct, fieldCircle, peaks, softmax, type Field, type IdentifyMeta, type Square } from '../lib/identifyScore';

const BASE = `${import.meta.env.BASE_URL}models/identify/`;
/** `file` is a library photo served by /api/learn, or `ref/…` for one shipped with the model; empty when it cannot be shown. */
export interface Reference { file: string; cls: number; credit: string; page?: string }
export interface RefsFile { credits: string[]; cls: number[]; photos: [index: number, file: string, credit: number, page?: string][] }
interface Loaded { meta: IdentifyMeta; refs: Reference[]; vectors: Int8Array; dim: number; run: Run }
type Output = Record<string, { data: Float32Array; dims: readonly number[] }>;
/** `net` picks the model: `name` says what something is, `find` says where small targets are. */
type Run = (net: 'name' | 'find', pixels: Float32Array, width: number, height: number, outputs: string[]) => Promise<Output>;
/** `cells` is an 8 × 8 grid of class scores: where in the crop the model sees each class. */
export interface Reading { probs: number[]; stage: number[]; attr: number[]; cells: Float32Array; embedding: Float32Array }
export interface Similar extends Reference { cosine: number }

let loading: Promise<Loaded> | null = null;

async function download(url: string, onProgress?: (fraction: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`模型下載失敗（HTTP ${res.status}）。`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  const chunks: Uint8Array[] = [];
  let n = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length;
    if (total) onProgress?.(Math.min(1, n / total));
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out.buffer;
}

async function startWorker(models: { name: ArrayBuffer; find: ArrayBuffer }): Promise<Run> {
  const worker = new Worker(new URL('./identify.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (o: Output) => void; reject: (e: Error) => void }>();
  let last = 0;
  const failAll = (message: string) => { waiting.forEach(w => w.reject(new Error(message))); waiting.clear(); };
  worker.onmessage = (e: MessageEvent<WorkerReply>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if ('error' in e.data) w?.reject(new Error(e.data.error)); else w?.resolve(e.data.result);
  };
  worker.onerror = () => failAll('這個瀏覽器無法執行辨識模型，請更新瀏覽器再試。');
  const send = (message: object, transfer: Transferable[]) => new Promise<Output>((resolve, reject) => {
    const id = ++last;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, ...message }, transfer);
  });
  await send({ models }, Object.values(models));
  return (net, pixels, width, height, outputs) => send({ net, pixels, width, height, outputs }, [pixels.buffer]);
}

function unpack(f: RefsFile): Reference[] {
  const refs: Reference[] = f.cls.map(cls => ({ cls, file: '', credit: '' }));
  for (const [i, file, credit, page] of f.photos) refs[i] = { ...refs[i], file, credit: f.credits[credit], page };
  return refs;
}

/** Address of a reference photo shipped with the model. */
export const shippedPhoto = (file: string) => BASE + file;

export function loadIdentifier(onProgress?: (fraction: number) => void): Promise<Loaded> {
  if (!loading) {
    loading = (async () => {
      const meta: IdentifyMeta = await fetch(`${BASE}meta.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('辨識模型讀取失敗。'); return r.json(); });
      const v = `?v=${encodeURIComponent(meta.version)}`;
      const [refs, vectors, find, name] = await Promise.all([
        fetch(`${BASE}refs.json${v}`).then(r => { if (!r.ok) throw new Error('辨識模型讀取失敗。'); return r.json() as Promise<RefsFile>; }).then(unpack),
        download(`${BASE}refs.bin${v}`),
        download(`${BASE}finder.onnx${v}`),
        download(`${BASE}model.onnx${v}`, onProgress),
      ]);
      const run = await startWorker({ name, find });
      const bytes = new Int8Array(vectors);
      return { meta, refs, vectors: bytes, dim: bytes.length / refs.length, run };
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

/** RGB values of one square of the photo (the whole photo when `from` is left out), scaled to width × height. */
function pixels(source: HTMLCanvasElement, width: number, height: number, from?: Square): Float32Array {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  if (from) g.drawImage(source, from.x, from.y, from.size, from.size, 0, 0, width, height);
  else g.drawImage(source, 0, 0, width, height);
  const d = g.getImageData(0, 0, width, height).data;
  const out = new Float32Array(width * height * 3);
  for (let i = 0, j = 0; i < d.length; i += 4) { out[j++] = d[i]; out[j++] = d[i + 1]; out[j++] = d[i + 2]; }
  return out;
}

/** How much of the crop the second, closer look keeps. */
const CLOSER = 0.65;

/** Reads one square crop twice, whole and a little closer, and averages the two. */
export async function readPhoto(crop: HTMLCanvasElement): Promise<Reading> {
  const { meta, run } = await loadIdentifier();
  const side = crop.width, inset = side * (1 - CLOSER) / 2;
  const probs: number[][] = [], stages: number[][] = [], attrs: number[][] = [];
  let cells = new Float32Array(0);
  let embedding = new Float32Array(0);
  for (const from of [{ x: 0, y: 0, size: side }, { x: inset, y: inset, size: side * CLOSER }]) {
    const out = await run('name', pixels(crop, meta.input, meta.input, from), meta.input, meta.input, ['logits', 'stage', 'attr', 'cells', 'embedding']);
    probs.push(softmax(out.logits.data, meta.temperature));
    stages.push(softmax(out.stage.data));
    attrs.push(Array.from(out.attr.data, v => 1 / (1 + Math.exp(-v))));
    if (!embedding.length) { embedding = Float32Array.from(out.embedding.data); cells = Float32Array.from(out.cells.data); }
  }
  return { probs: average(probs), stage: average(stages), attr: average(attrs), cells, embedding };
}

/**
 * The crop without the black surround of an eyepiece: cut to the bright field, with the corners in the field's own
 * background colour. The model takes a black surround for part of the picture. Other crops come back unchanged.
 */
export function withoutSurround(crop: HTMLCanvasElement): HTMLCanvasElement {
  const grid = 96, seen = blackSurround(pixels(crop, grid, grid), grid, grid);
  if (!seen) return crop;
  const canvas = (side: number) => { const c = document.createElement('canvas'); c.width = c.height = side; return c; };
  const mask = canvas(grid), m = mask.getContext('2d')!, shape = m.createImageData(grid, grid);
  seen.keep.forEach((v, i) => { shape.data[i * 4 + 3] = v * 255; });
  m.putImageData(shape, 0, 0);
  const field = canvas(crop.width), f = field.getContext('2d')!;
  f.imageSmoothingQuality = 'high';
  f.drawImage(crop, 0, 0);
  f.globalCompositeOperation = 'destination-in';
  f.drawImage(mask, 0, 0, crop.width, crop.width);
  const out = canvas(crop.width), g = out.getContext('2d')!, k = crop.width / grid, { left, top, right, bottom } = seen.box;
  const size = Math.max(right - left, bottom - top) * k;
  g.fillStyle = `rgb(${seen.background.map(Math.round).join(',')})`;
  g.fillRect(0, 0, crop.width, crop.width);
  g.imageSmoothingQuality = 'high';
  g.drawImage(field, (left + right) / 2 * k - size / 2, (top + bottom) / 2 * k - size / 2, size, size, 0, 0, crop.width, crop.width);
  return out;
}

const FINDER_SCALES = [384, 768, 1536]; // short side of the photo in pixels: large, medium and small targets
const MAP_SCALES = [1, 1.75]; // short side of the photo, in model inputs: targets that fill much of the photo, such as insects
const MAX_AREA = 4_000_000;
/** Side of the crop to read, compared with the target in it. The model was trained on crops cut this way. */
export const MARGIN = 1.5;
/** Least share of parasite names for a proposed target to be kept. */
const ALIVE = 0.4;
/** Handicap of the large squares: a precise target wins over a patch of background that happens to resemble something. */
const LARGE = 0.5;
/** Side in photo pixels under which a target loses rank: enlarged that much, an air bubble passes for an oocyst. */
const TINY = 60;
/** `score`: similarity of its best parasite name; `rank`: how surely this is the thing to read. */
export interface Target extends Square { score: number; rank: number }

/** Photo size with this short side, rounded so both sides suit the models. */
function fit(photo: HTMLCanvasElement, short: number): [number, number] {
  const k = short / Math.min(photo.width, photo.height);
  return [Math.max(64, Math.round(photo.width * k / 32) * 32), Math.max(64, Math.round(photo.height * k / 32) * 32)];
}

/** The round eyepiece field in the photo, if its edge shows. */
export function findField(photo: HTMLCanvasElement): Field | null {
  const k = 256 / Math.max(photo.width, photo.height), w = Math.round(photo.width * k), h = Math.round(photo.height * k);
  const rgb = pixels(photo, w, h);
  const f = fieldCircle(Float32Array.from({ length: w * h }, (_, i) => rgb[i * 3] * 0.299 + rgb[i * 3 + 1] * 0.587 + rgb[i * 3 + 2] * 0.114), w, h);
  return f && { x: f.x / k, y: f.y / k, radius: f.radius / k };
}

/** The largest square of the eyepiece field, or of the middle of the photo when no field shows. */
export function wholeView(photo: HTMLCanvasElement, field: Field | null): Square {
  const size = Math.min(photo.width, photo.height, field ? field.radius * 2 : Infinity);
  const from = (middle: number, side: number) => Math.max(0, Math.min(side - size, middle - size / 2));
  return { size, x: from(field?.x ?? photo.width / 2, photo.width), y: from(field?.y ?? photo.height / 2, photo.height) };
}

/** Looks inside the eyepiece field only, so that small targets are read as large as the photo allows. */
export async function findTargets(photo: HTMLCanvasElement, field: Field | null, cancelled: () => boolean): Promise<Target[]> {
  if (!field) return searchPhoto(photo, cancelled);
  const x = Math.max(0, Math.floor(field.x - field.radius)), y = Math.max(0, Math.floor(field.y - field.radius));
  const c = document.createElement('canvas');
  c.width = Math.min(photo.width, Math.ceil(field.x + field.radius)) - x; c.height = Math.min(photo.height, Math.ceil(field.y + field.radius)) - y;
  c.getContext('2d')!.drawImage(photo, -x, -y);
  return (await searchPhoto(c, cancelled)).map(t => ({ ...t, x: t.x + x, y: t.y + y }))
    .filter(t => Math.hypot(t.x + t.size / 2 - field.x, t.y + t.size / 2 - field.y) < field.radius);
}

/**
 * Looks for parasites in a whole photo: one small model proposes targets at several scales, then the main model reads each.
 * Returns up to three squares, best first; empty when nothing in the photo looks like a parasite.
 */
async function searchPhoto(photo: HTMLCanvasElement, cancelled: () => boolean): Promise<Target[]> {
  const { meta, run } = await loadIdentifier();
  const parasite = meta.classes.map(c => c.kind === 'parasite');
  const best = (p: number[]) => p.reduce((m, v, i) => parasite[i] ? Math.max(m, v) : m, 0);
  const short = Math.min(photo.width, photo.height);
  const square = (x: number, y: number, size: number): Square => {
    const s = Math.min(short, size);
    return { size: s, x: Math.max(0, Math.min(photo.width - s, x - s / 2)), y: Math.max(0, Math.min(photo.height - s, y - s / 2)) };
  };
  const small: (Square & { score: number })[] = [], large: (Square & { score: number })[] = [];
  for (const side of FINDER_SCALES) {
    if (cancelled()) return [];
    if (side > short * 1.3) break; // enlarging a small photo further shows nothing new
    const [w, h] = fit(photo, side);
    if (w * h > MAX_AREA) break;
    const { data, dims } = (await run('find', pixels(photo, w, h), w, h, ['boxes'])).boxes;
    for (const b of boxesFrom(data, dims[2], meta.finder)) small.push({ ...square(b.x * photo.width / w, b.y * photo.height / h, b.size * MARGIN * short / side), score: b.score });
  }
  for (const scale of MAP_SCALES) {
    if (cancelled()) return [];
    const [w, h] = fit(photo, scale * meta.input);
    if (scale > 1 && scale * meta.input > short * 1.5) break;
    const { data, dims } = (await run('name', pixels(photo, w, h), w, h, ['map'])).map;
    const [, rows, cols, n] = dims;
    const scores = Array.from({ length: rows * cols }, (_, i) => best(softmax(data.subarray(i * n, (i + 1) * n), meta.temperature)));
    const step = 32 * photo.width / w, size = meta.input * short / (scale * meta.input);
    for (const p of peaks(scores, cols, 2)) large.push({ ...square(p.col * step + size / 2, p.row * step + size / 2, size), score: p.score });
  }
  const top = <T extends Square & { score: number }>(l: T[], n: number) => distinct(l.sort((a, b) => b.score - a.score)).slice(0, n);
  const read = async (q: Square) => {
    const all: number[][] = [];
    let cells = new Float32Array(0);
    for (const k of [1, CLOSER]) {
      const inset = q.size * (1 - k) / 2;
      const out = await run('name', pixels(photo, meta.input, meta.input, { x: q.x + inset, y: q.y + inset, size: q.size * k }), meta.input, meta.input, ['logits', 'cells']);
      all.push(softmax(out.logits.data, meta.temperature));
      if (!cells.length) cells = Float32Array.from(out.cells.data);
    }
    const p = average(all), score = best(p);
    return { score, alive: p.reduce((a, v, i) => a + (parasite[i] ? v : 0), 0), middle: centreOf(cells, p.indexOf(score), p.length) };
  };
  const found: Target[] = [];
  for (const f of top(small, 6)) {
    if (cancelled()) return [];
    const { score, alive } = await read(f);
    if (alive >= ALIVE) found.push({ ...f, score, rank: f.score * alive * Math.min(1, f.size / TINY) });
  }
  for (const f of top(large, 2)) {
    if (cancelled()) return [];
    // These squares sit on a coarse grid: read once more with the strongest part in the middle, and keep the better of the two.
    let square: Square = f, { score, middle } = await read(f);
    const inside = (v: number, side: number) => Math.max(0, Math.min(side - f.size, v));
    const moved = { size: f.size, x: inside(f.x + (middle.x - 0.5) * f.size, photo.width), y: inside(f.y + (middle.y - 0.5) * f.size, photo.height) };
    const again = await read(moved);
    if (again.score > score) { square = moved; score = again.score; }
    if (score >= meta.unsure) found.push({ x: square.x, y: square.y, size: square.size, score, rank: score * LARGE });
  }
  return distinct(found.sort((a, b) => b.rank - a.rank)).slice(0, 3);
}

/** Side of a square kept for a second opinion: every pixel the photo has, within reason. */
export const sharpSide = (side: number) => Math.round(Math.max(448, Math.min(1024, side)));

/** The square of the photo as its own picture, the way PhotoFramer hands it over. */
export function cut(photo: HTMLCanvasElement, s: Square, out = 448): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = out;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(photo, s.x, s.y, s.size, s.size, 0, 0, out, out);
  return c;
}

/** A photo of a known species with an open licence, which may be shown next to the person's own and passed on for comparison. */
export interface Known { key: string; id: string; credit: string; page: string; cosine: number }
export const knownPhoto = (id: string) => `${BASE}known/${id}.jpg`;
let known: Promise<{ rows: [string, string, string, string][]; vectors: Int8Array }> | null = null;
/** For each of these classes, up to three known photos closest to this one, from different sources where possible. */
export async function knownPhotos(reading: Reading, keys: string[]): Promise<Map<string, Known[]>> {
  const { meta } = await loadIdentifier(), v = `?v=${encodeURIComponent(meta.version)}`;
  known ??= Promise.all([fetch(`${BASE}known/known.json${v}`).then(r => { if (!r.ok) throw new Error('已知照片讀取失敗。'); return r.json(); }), download(`${BASE}known/known.bin${v}`)]).then(([rows, b]) => ({ rows, vectors: new Int8Array(b) }));
  known.catch(() => { known = null; });
  const { rows, vectors } = await known, dim = reading.embedding.length, qn = Math.hypot(...reading.embedding) || 1;
  return new Map(keys.map(key => {
    const list = rows.flatMap(([k, id, credit, page], n) => {
      if (k !== key) return [];
      let dot = 0, len = 0;
      for (let i = 0, at = n * dim; i < dim; i++, at++) { dot += reading.embedding[i] * vectors[at]; len += vectors[at] ** 2; }
      return [{ key, id, credit, page, cosine: dot / (qn * Math.sqrt(len) || 1) }];
    }).sort((a, b) => b.cosine - a.cosine);
    const apart = list.filter((k, i) => list.findIndex(o => o.page === k.page) === i);
    return [key, apart.slice(0, 3)];
  }));
}

/** Library photos closest to this one, best first. */
export async function similarPhotos(readings: Reading[]): Promise<{ all: Similar[]; best: number }> {
  const { refs, vectors, dim } = await loadIdentifier();
  const q = new Float32Array(dim);
  for (const r of readings) r.embedding.forEach((v, i) => { q[i] += v / readings.length; });
  const qn = Math.hypot(...q) || 1;
  const all = refs.map((r, n) => {
    let dot = 0, len = 0;
    for (let i = 0, at = n * dim; i < dim; i++, at++) { dot += q[i] * vectors[at]; len += vectors[at] * vectors[at]; }
    return { ...r, cosine: dot / (qn * Math.sqrt(len) || 1) };
  }).sort((a, b) => b.cosine - a.cosine);
  return { all, best: all[0]?.cosine ?? 0 };
}
