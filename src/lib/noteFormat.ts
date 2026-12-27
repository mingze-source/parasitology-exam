// Turns a free-text question note into structured blocks for display.
//
// Notes are often pasted from Word, which loses the line breaks but keeps
// bullet characters, e.g.
//   "弓蟲 (Toxoplasma gondii) 弓蟲在…。 •	速殖子 (Tachyzoite)： o	常見於… o	形態： 大小約 4-8 m …"
// Rules:
//   •  (and line breaks)            -> level-1 item
//   o / ◦ / ▪ standing alone, (1) ① -> level-2 item
//   "標題：" at the start of an item -> label (bold); an item that is ONLY "標題：" is a heading
//   known headings written mid-paragraph ("…。診斷：…") start a new line
//   "4-8um" / "4-8 µm"              -> "4-8 μm" (a bare "m" stays metres)

export type NoteBlock =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string; level: 0 | 1 | 2 }
  | { kind: 'item'; level: 0 | 1 | 2; mark?: string; label?: string; text: string };

const HEADING_WORDS = '診斷方法|臨床症狀|中間宿主|保蟲宿主|感染途徑|感染媒介|傳播媒介|基本構造|快速判讀|生活史|感染源|終宿主|致病力|成蟲|幼蟲|蟲卵|診斷|臨床|治療|宿主|特徵|形態|鑑別|備註|蟲體|致病|卵';

const L1 = '\u0001'; // level-1 marker
const L2 = '\u0002'; // level-2 marker

function normalise(raw: string): string {
  let t = String(raw || '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/ /g, ' ');

  // Drop stray spaces before Chinese punctuation ("μm 。" -> "μm。")
  t = t.replace(/[ \t]+([。，、；：！？])/g, '$1');

  // Tidy up micrometre units: "8um" / "8 µm" -> "8 μm".
  // A bare "m" is left alone: "4-10 m" is metres (a tapeworm), not a lost μ.
  t = t.replace(/(\d)\s*[μµu]m(?=$|[\s，,。.;；x×＊*）)\]、])/g, '$1 μm');

  // Bullets
  t = t.replace(/\s*[•●]\s*/g, `\n${L1}`);
  t = t.replace(/(^|\s)[o◦▪‣]\s+(?=\S)/g, `\n${L2}`);

  // Numbered items written inline: （1）… (2)… ①…
  t = t.replace(/\s*(?=[（(][0-9一二三四五六七八九十]{1,2}[）)])/g, `\n${L2}`);
  t = t.replace(/\s*(?=[①-⑳])/g, `\n${L2}`);

  // Known headings written mid-paragraph
  t = t.replace(new RegExp(`(?<=[。；;！!？?])\\s*(?=(?:${HEADING_WORDS})[：:])`, 'g'), '\n');

  // Any short label right after a full stop starts a new line ("…μm 。 鞘膜： 無鞘 。 尾部特徵： …")
  t = t.replace(/(?<=[。；;])\s*(?=[^\s。；;：:，,()（）]{1,8}\s*[：:])/g, '\n');

  return t;
}

// "形態： 大小約…" -> label "形態", text "大小約…". Labels are short and contain no sentence punctuation.
function splitLabel(text: string): { label?: string; text: string } {
  const m = text.match(/^([^：:。，,；;]{1,16}?)\s*[：:]\s*/);
  if (!m) return { text };
  return { label: m[1].trim(), text: text.slice(m[0].length).trim() };
}

export function parseNote(raw: string): NoteBlock[] {
  const lines = normalise(raw).split('\n');
  const blocks: NoteBlock[] = [];
  let first = true;

  for (let line of lines) {
    let level: 0 | 1 | 2 = 0;
    if (line.startsWith(L1)) { level = 1; line = line.slice(1); }
    else if (line.startsWith(L2)) { level = 2; line = line.slice(1); }
    line = line.trim();
    if (!line) continue;

    // Leading "中文名 (Latin name)" on the very first line becomes a title
    if (first && level === 0) {
      const t = line.match(/^([一-鿿]{1,12}\s*[（(][A-Za-z][A-Za-z .]*[)）])\s*/);
      if (t) {
        blocks.push({ kind: 'title', text: t[1] });
        line = line.slice(t[0].length).trim();
      }
    }
    first = false;
    if (!line) continue;

    let mark: string | undefined;
    const num = line.match(/^(?:[（(][0-9一二三四五六七八九十]{1,2}[）)]|[①-⑳])/);
    if (num) {
      mark = num[0].replace(/（/g, '(').replace(/）/g, ')');
      line = line.slice(num[0].length).trim();
    }

    // A short line that only ends with a colon is a sub-heading ("緩殖子 (Bradyzoite) 與包囊 (Cyst)：")
    const onlyHeading = line.match(/^([^：:。；;]{1,40})[：:]$/);
    if (onlyHeading) {
      blocks.push({ kind: 'heading', text: onlyHeading[1].trim(), level });
      continue;
    }

    const { label, text } = splitLabel(line);
    if (label && !text) {
      blocks.push({ kind: 'heading', text: label, level });
    } else {
      blocks.push({ kind: 'item', level, mark, label, text: label ? text : line });
    }
  }
  return blocks;
}
