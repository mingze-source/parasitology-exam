// Small BM25 search over the learning-zone notes (content/learn/search.json).
// Chinese text is indexed as character bigrams, Latin text as lower-case words,
// so it works without a word segmenter or an embedding model.
import fs from "fs";
import path from "path";
import { otherNames } from "../../src/lib/aliases.js";

export interface Chunk { kind: "species" | "topic"; id: string; title: string; ref: any; text: string }
export interface Hit extends Chunk { score: number }

const FACTS = "重點速查";

let chunks: Chunk[] | null = null;
let docs: Map<string, number>[] = [];
let lengths: number[] = [];
let df = new Map<string, number>();
let avgLen = 1;

// Question words that say nothing about the topic ("為什麼", "要用什麼藥", "哪些")
const STOP = /為什麼|什麼|怎麼|如何|哪些|哪一|哪種|請問|是不是|有沒有|差在|會不會|可以|要用|一下|請|嗎|呢|的|是|和|與|及|或/g;

export function tokens(text: string): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase().replace(STOP, " ");
  for (const w of lower.match(/[a-z][a-z0-9-]{2,}/g) || []) out.push(w);
  const cjk = lower.replace(/[^一-鿿]+/g, " ").split(" ").filter(Boolean);
  for (const run of cjk) {
    if (run.length === 1) { out.push(run); continue; }
    for (let i = 0; i < run.length - 1; i++) out.push(run.slice(i, i + 2));
  }
  return out;
}

function load() {
  if (chunks) return;
  const file = path.join(process.cwd(), "content", "learn", "search.json");
  // long sections are split into ~900-character windows so the passage sent to the model holds the matching sentences
  const raw = JSON.parse(fs.readFileSync(file, "utf8")).chunks as Chunk[];
  chunks = [];
  for (const c of raw) {
    if (c.text.length <= 1200) { chunks.push(c); continue; }
    const lines = c.text.split("\n");
    let buf = "";
    for (const line of lines) {
      if (buf && buf.length + line.length > 900) { chunks.push({ ...c, text: buf }); buf = buf.slice(-150); }
      buf += (buf ? "\n" : "") + line;
    }
    if (buf.trim()) chunks.push({ ...c, text: buf });
  }
  // One short passage per species with its key facts (感染期、宿主、部位、診斷、治療)
  const dir = path.join(process.cwd(), "content", "learn", "species");
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json"))) {
    const { id, zh, latin, quick, refs } = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const facts = Object.entries(quick || {}).filter(([, v]) => v).map(([k, v]) => `${k}：${v}`);
    if (facts.length) chunks.push({ kind: "species", id, title: `${zh}｜${FACTS}`, ref: refs?.[0] || null, text: `${zh}（${latin}）。${facts.join("。")}` });
  }
  docs = chunks.map(c => {
    const tf = new Map<string, number>();
    // the title (species + section) counts three times: "間日瘧原蟲｜生活史" should win for 間日瘧 questions
    for (const t of tokens(`${c.title} ${c.title} ${c.title} ${c.text}`)) tf.set(t, (tf.get(t) || 0) + 1);
    return tf;
  });
  lengths = docs.map(d => [...d.values()].reduce((a, b) => a + b, 0));
  avgLen = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  df = new Map();
  for (const d of docs) for (const t of d.keys()) df.set(t, (df.get(t) || 0) + 1);
}

// What the question asks about, in the words of the section titles: "引起什麼病" is under 致病與臨床
const SECTIONS: [RegExp, string][] = [
  [/什麼病|引起|造成|症狀|疾病|危害/, "致病與臨床"],
  [/治療|用藥|什麼藥|診斷|檢查|檢驗/, "診斷與治療"],
  [/怎麼感染|如何感染|傳染|傳播|感染期|宿主/, "生活史 概述"],
  [/卵/, "蟲卵"],
];

const MALARIA = "瘧原蟲";
const MALARIA_SECTIONS: [RegExp, string][] = [
  [/治療|用藥|什麼藥|預防/, "治療"],
  [/診斷|檢查|檢驗/, "診斷"],
  [/什麼病|症狀|臨床|併發症|危害/, "臨床"],
  [/宿主|感染期|生活史|怎麼感染|復發/, "生活史"],
];

// Everyday words for what the notes call something else
const WORDS: [RegExp, string][] = [
  [/生魚|魚生|沒煮熟的魚/, "淡水魚 海魚 魚肉"],
  [/牛肉|豬肉/, "囊尾幼蟲 牛 豬"],
  [/螃蟹|蝲蛄/, "蟹 肺吸蟲"],
  [/尿液|小便|血尿/, "尿液 檢體 埃及血吸蟲"],
  [/愛滋|AIDS|CD4|免疫/i, "免疫不全 伺機性感染 腦炎"],
  [/瘧疾|黑水熱/, "瘧原蟲 惡性瘧"],
  [/游泳|嗆水|溫泉/, "福氏內格里阿米巴 水"],
  [/蚊/, "瘧蚊 斑蚊 家蚊 病媒 瘧原蟲 絲蟲"],
  [/隱形眼鏡|角膜/, "棘阿米巴 角膜炎"],
];

// Every name of a species, longest first, so "犬蛔蟲" is not read as "蛔蟲"
type Named = { id: string; zh: string };
let names: [string, Named[]][] | null = null;
function speciesNames() {
  if (names) return names;
  const { species } = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content", "learn", "index.json"), "utf8"));
  const all = new Map<string, Named[]>();
  for (const { id, zh, latin, aliases } of species) {
    for (const name of new Set([zh, latin, ...aliases, ...otherNames(zh)].map((n: string) => (n || "").toLowerCase()))) {
      if (name.length > 1) all.set(name, [...(all.get(name) || []), { id, zh }]);
    }
  }
  return names = [...all].sort((a, b) => b[0].length - a[0].length);
}

/** The species a question names, by any of their names. */
export function namedSpecies(query: string): Named[] {
  let left = query.toLowerCase();
  const found = new Map<string, Named>();
  for (const [name, species] of speciesNames()) {
    const at = left.indexOf(name);
    if (at < 0 || (/^[a-z]/.test(name) && /[a-z]/.test((left[at - 1] || "") + (left[at + name.length] || "")))) continue;
    for (const s of species) found.set(s.id, s);
    left = left.replaceAll(name, " ".repeat(name.length));
  }
  return [...found.values()];
}

/** The passages that answer the question best. A species the question names always gets its share of them. */
export function search(query: string, k = 8): Hit[] {
  load();
  const named = namedSpecies(query);
  // "寄生蟲" and "感染" are in nearly every passage, so they do not help to choose between parasites
  const about = named.length ? query : query.replace(/寄生蟲|感染(?!期|型)/g, " ") || query;
  const asked = new Set(tokens([about, ...named.map(s => s.zh)].join(" ")));
  const alike = WORDS.filter(([word]) => word.test(query)).flatMap(([, words]) => tokens(words)).filter(t => !asked.has(t));
  // The section words count half, so other parasites' sections do not crowd out the one asked about
  const section = SECTIONS.filter(([words]) => words.test(query)).flatMap(([, title]) => tokens(title)).filter(t => !asked.has(t));
  const q = [...[...asked].map(t => [t, 1] as const), ...[...new Set([...section, ...alike])].map(t => [t, 0.5] as const)];
  const N = chunks!.length;
  const k1 = 1.4, b = 0.75;
  const scored = chunks!.map((c, i) => {
    let s = 0;
    for (const [t, weight] of q) {
      const f = docs[i].get(t);
      if (!f) continue;
      const n = df.get(t) || 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += weight * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * lengths[i] / avgLen));
    }
    return { ...c, score: s };
  }).filter(h => h.score > 0).sort((a, b) => b.score - a.score);

  const picked: Hit[] = [];
  const add = (h?: Hit) => { if (h && picked.length < k && !picked.some(p => p === h || p.text === h.text)) picked.push(h); };
  if (named.length) {
    const share = Math.max(1, Math.floor((named.length === 1 ? 4 : k) / named.length));
    const own = named.map(s => scored.filter(h => h.id === s.id));
    if (named.length <= k / 2) for (const hits of own) add(hits.find(h => h.title.endsWith(FACTS)));
    for (let i = 0; i < share; i++) for (const hits of own) add(hits[i]);
  } else {
    // "哪些寄生蟲…": one passage of each parasite, then the key facts of others that match, so that the list is complete
    const seen = new Map<string, number>();
    const each = (hits: Hit[], most: number) => {
      for (const h of hits) {
        const n = seen.get(h.id) || 0;
        if (picked.length < most && n < (h.kind === "topic" ? 3 : 1)) { seen.set(h.id, n + 1); picked.push(h); }
      }
    };
    each(scored.filter(h => !h.title.endsWith(FACTS)), k);
    each(scored.filter(h => h.title.endsWith(FACTS)), k + 6);
    return picked;
  }
  // The malaria parasites share one topic page for disease, diagnosis and treatment: the section asked about comes first
  if (named.some(s => s.zh.endsWith(MALARIA))) {
    const headings = MALARIA_SECTIONS.filter(([words]) => words.test(query)).map(([, heading]) => heading);
    for (const heading of headings) add(scored.find(h => h.title.startsWith(MALARIA) && h.title.split("｜")[1]?.includes(heading)));
  }
  // then one passage of each other section, so that the windows of one long table do not fill the rest
  for (const h of scored) if (!picked.some(p => p.title === h.title)) add(h);
  for (const h of scored) add(h);
  return picked;
}
