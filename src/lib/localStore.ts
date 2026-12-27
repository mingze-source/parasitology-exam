// A guest's own records (exams, mistakes, bookmarks, notes…), kept in this browser's IndexedDB.
// Implements the few Firestore operations the site uses on personal data.
import { Timestamp } from 'firebase/firestore';

type Data = Record<string, any>;
type Rows = Map<string, Data>;
export interface LocalRef { local: true; name: string; id: string }
export interface LocalQuery { local: true; name: string; filters: Filter[] }
export type Filter = { where: [string, any] } | { orderBy: [string, 'asc' | 'desc'] } | { limit: number };

const isPlain = (v: any): v is Data => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
function mapValues(v: any, leaf: (x: any) => any): any {
  if (Array.isArray(v)) return v.map(x => mapValues(x, leaf));
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapValues(x, leaf)]));
  return leaf(v);
}
// Stored as Date; read back as Timestamp, like Firestore does
const pack = (d: Data): Data => mapValues(d, x => (x instanceof Timestamp ? x.toDate() : x));
const unpack = (d: Data): Data => mapValues(d, x => (x instanceof Date ? Timestamp.fromDate(x) : x));
export function merge(a: Data, b: Data): Data {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = isPlain(v) && isPlain(out[k]) ? merge(out[k], v) : v;
  return out;
}

// ------------------------------------------------------------ storage
let database: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  return database ||= new Promise(resolve => {
    try {
      const r = indexedDB.open('guest-records', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('collections');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch { resolve(null); } // private mode: records last until the page is closed
  });
}
const tables = new Map<string, Promise<Rows>>();
function table(name: string): Promise<Rows> {
  let t = tables.get(name);
  if (!t) {
    t = open().then(d => d ? new Promise<Rows>(resolve => {
      const r = d.transaction('collections').objectStore('collections').get(name);
      r.onsuccess = () => resolve(r.result || new Map());
      r.onerror = () => resolve(new Map());
    }) : new Map());
    tables.set(name, t);
  }
  return t;
}
async function persist(names: Iterable<string>) {
  const d = await open();
  if (!d) return;
  const rows = await Promise.all([...new Set(names)].map(async n => [n, await table(n)] as const));
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction('collections', 'readwrite');
    for (const [n, r] of rows) tx.objectStore('collections').put(r, n);
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// ------------------------------------------------------------ operations
export type Change = { ref: LocalRef; data: Data | null; merge?: boolean };
export async function apply(changes: Change[]) {
  for (const { ref, data, merge: keep } of changes) {
    const t = await table(ref.name);
    if (data === null) t.delete(ref.id);
    else t.set(ref.id, keep ? merge(t.get(ref.id) || {}, pack(data)) : pack(data));
  }
  await persist(changes.map(c => c.ref.name));
}
const snapshot = (id: string, d?: Data) => ({ id, exists: () => !!d, data: () => (d ? unpack(d) : undefined) });
export async function read(ref: LocalRef) { return snapshot(ref.id, (await table(ref.name)).get(ref.id)); }
export async function list(q: LocalQuery) {
  let rows = [...await table(q.name)];
  for (const f of q.filters) {
    if ('where' in f) rows = rows.filter(([, d]) => d[f.where[0]] === f.where[1]);
    else if ('orderBy' in f) {
      const [key, dir] = f.orderBy;
      rows.sort(([, a], [, b]) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (dir === 'desc' ? -1 : 1));
    } else rows = rows.slice(0, f.limit);
  }
  const docs = rows.map(([id, d]) => snapshot(id, d));
  return { docs, size: docs.length, empty: !docs.length };
}
