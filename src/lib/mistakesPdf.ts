import {resolvePhoto} from '../BankImage'
import {lookup} from '../catalog'
import { parseNote } from './noteFormat';
// Export a list of questions (with their images) as a printable PDF.
//
// We build a print-ready HTML document in a new window and open the browser's
// print dialog, where the user chooses "Save as PDF". Doing it through the
// browser (instead of a JS PDF library) keeps Chinese text and the question
// images working without bundling large fonts or hitting cross-origin image
// restrictions. A diagonal watermark is repeated on every printed page.

export interface PdfItem {
  imageUrl: string;
  answer: string;
  category: string;
  note?: string;
  userAnswer?: string;
  dateText?: string;
}

export interface PdfOptions {
  title: string;
  subtitle?: string;
  watermark: string;
  items: PdfItem[];
}

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Italicise Latin words (scientific names) after escaping.
function sci(s: string): string {
  return esc(s).replace(/(?<![μµA-Za-z])([A-Za-z][A-Za-z.]+(?:\s+[a-z][a-z.]*)?)/g, '<i>$1</i>');
}

// ---- Note formatting (shared parser with the website) ----
function formatNote(note: string): string {
  return parseNote(note).map(b => {
    if (b.kind === 'title') return `<div class="n-title">${sci(b.text)}</div>`;
    if (b.kind === 'heading') return `<div class="n-heading lv${b.level}">${sci(b.text)}</div>`;
    const bullet = b.mark ?? (b.level === 1 ? '•' : b.level === 2 ? '◦' : '');
    const label = b.label ? `<b class="n-label">${esc(b.label)}：</b>` : '';
    return `<div class="n-item lv${b.level}">${bullet ? `<span class="n-mark">${esc(bullet)}</span>` : ''}<span>${label}${sci(b.text)}</span></div>`;
  }).join('');
}

function buildHtml(opts: PdfOptions): string {
  // Watermark: one SVG tile (microscope icon + system name) repeated with an
  // SVG pattern. SVG fills print reliably, unlike CSS backgrounds.
  const wmColor = 'rgba(28,31,30,0.10)';
  const watermarkSvg = `<svg class="wm" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
    <defs>
      <pattern id="wm-tile" width="330" height="170" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
        <g transform="translate(16,52) scale(1.1)" fill="none" stroke="${wmColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 1 1-2-2V6h6v4.13"/><path d="M12 21a2 2 0 0 0 2-2c0-1.35-1.5-2.1-3-3"/>
        </g>
        <text x="52" y="76" fill="${wmColor}" font-size="17" font-weight="700" letter-spacing="1.5" font-family="'Noto Sans TC', sans-serif">${esc(opts.watermark)}</text>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#wm-tile)"/>
  </svg>`;

  const cards = opts.items.map((it, i) => `
    <article class="card">
      <div class="num">${i + 1}</div>
      <div class="img"><img src="${esc(it.imageUrl)}" referrerpolicy="no-referrer" alt=""></div>
      <dl>
        <div><dt>正確答案</dt><dd class="answer">${sci(it.answer)}</dd></div>
        <div><dt>分類</dt><dd>${esc(it.category)}</dd></div>
        ${it.userAnswer !== undefined ? `<div><dt>你的作答</dt><dd>${it.userAnswer ? sci(it.userAnswer) : '<span class="muted">（未作答）</span>'}</dd></div>` : ''}
        
        ${it.dateText ? `<div><dt>記錄時間</dt><dd class="muted">${esc(it.dateText)}</dd></div>` : ''}
      </dl>
      ${it.note ? `<section class="note-row"><div class="note-title">備註</div><div class="note">${formatNote(it.note)}</div></section>` : ''}
    </article>`).join('');

  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;700&family=Noto+Serif+TC:wght@700&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #fff; color: #1C1F1E; font-family: 'Noto Sans TC', system-ui, sans-serif; }
  body { padding: 16px; }
  .toolbar { position: sticky; top: 0; z-index: 10; display: flex; gap: 12px; align-items: center; justify-content: space-between;
    background: #EEEEEB; border: 1px solid #D9D9D4; border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; font-size: 14px; }
  .toolbar button { font: inherit; font-weight: 700; color: #fff; background: #1F6F55; border: 0; border-radius: 8px; padding: 10px 18px; cursor: pointer; }
  @media print { body { padding: 0; } .toolbar { display: none !important; } }
  header { border-bottom: 2px solid #1C1F1E; padding-bottom: 8px; margin-bottom: 14px; }
  h1 { font-family: 'Noto Serif TC', serif; font-size: 22px; margin: 0 0 4px; }
  .sub { font-size: 12px; color: #575D5A; }
  .list { display: block; }
  .card { position: relative; display: grid; grid-template-columns: 58% 1fr; gap: 14px; align-items: start;
    border: 1px solid #D9D9D4; border-radius: 8px; padding: 12px; margin-bottom: 12px;
    break-inside: avoid; page-break-inside: avoid; }
  .num { position: absolute; top: -1px; left: -1px; background: #1C1F1E; color: #fff; font-size: 12px; font-weight: 700;
    padding: 2px 9px; border-radius: 8px 0 8px 0; }
  .img { background: #F7F7F5; border-radius: 6px; display: flex; align-items: center; justify-content: center; height: 72mm; overflow: hidden; }
  .img img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
  dl { margin: 0; display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
  dt { font-size: 11px; color: #575D5A; font-weight: 700; margin-bottom: 2px; }
  dd { margin: 0; font-size: 14px; line-height: 1.5; word-break: break-word; }
  dd.answer { font-size: 17px; font-weight: 700; }
  .note-row { grid-column: 1 / -1; border-top: 1px dashed #D9D9D4; padding-top: 10px; }
  .note-title { font-size: 11px; color: #575D5A; font-weight: 700; margin-bottom: 6px; }
  .note { font-size: 12.5px; line-height: 1.7; display: flex; flex-direction: column; gap: 5px; }
  .n-title { font-weight: 700; font-size: 13.5px; }
  .n-heading { font-weight: 700; color: #1F6F55; margin-top: 4px; }
  .n-heading.lv2 { padding-left: 18px; }
  .n-item { display: grid; grid-template-columns: auto 1fr; column-gap: 6px; align-items: baseline; }
  .n-item.lv0 { grid-template-columns: 1fr; }
  .n-item.lv1 { padding-left: 2px; }
  .n-item.lv2 { padding-left: 18px; }
  .n-mark { color: #1F6F55; font-weight: 700; white-space: nowrap; min-width: 0.9em; }
  .n-label { color: #1C1F1E; }
  .muted { color: #6A706D; }
  /* Watermark: fixed elements repeat on every printed page */
  .wm { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 5; pointer-events: none; }
  @media (max-width: 640px) { .card { grid-template-columns: 1fr; } .img { height: 60vw; } }
</style>
</head>
<body>
  ${watermarkSvg}
  <div class="toolbar">
    <span>在列印視窗的「目的地」選擇<b>「另存為 PDF」</b>即可存檔。</span>
    <button type="button" id="print">列印／另存 PDF</button>
  </div>
  <header>
    <h1>${esc(opts.title)}</h1>
    ${opts.subtitle ? `<div class="sub">${esc(opts.subtitle)}</div>` : ''}
  </header>
  <main class="list">${cards}</main>
</body>
</html>`;
}

function waitForImages(doc: Document, timeoutMs = 15000): Promise<void> {
  const imgs = Array.from(doc.images);
  const pending = imgs.filter(img => !img.complete);
  if (pending.length === 0) return Promise.resolve();
  return new Promise(resolve => {
    let left = pending.length;
    const done = () => { if (--left <= 0) resolve(); };
    pending.forEach(img => {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
    setTimeout(resolve, timeoutMs);
  });
}

/**
 * Opens the printable page. Must be called directly from a click handler so
 * the browser allows the new window. Returns false if it couldn't open.
 */
export function exportQuestionsPdf(opts: PdfOptions): boolean {

  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.body.textContent='正在讀取題圖…'
  void Promise.all(opts.items.map(async it=>{
    const src=lookup(it.imageUrl)?.source
    const credit=src?[src.provider,src.book,src.locator,src.author,src.license,src.url].filter(Boolean).join(' · '):''
    const imageUrl=await resolvePhoto(it.imageUrl).catch(()=>{return ''})
    return {...it,imageUrl,note:[it.note,credit?'圖片來源：'+credit:''].filter(Boolean).join('\n')}
  })).then(items=>{
  if(win.closed)return
  const html=buildHtml({...opts,items})
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.document.getElementById('print')?.addEventListener('click', () => win.print()); // the security policy blocks onclick=""
  const printWhenReady = async () => {
    try {
      await (win.document as any).fonts?.ready;
    } catch { /* ignore */ }
    await waitForImages(win.document);
    setTimeout(() => { try { win.focus(); win.print(); } catch { /* user can press the button */ } }, 300);
  };
  if (win.document.readyState === 'complete') printWhenReady();
  else win.addEventListener('load', printWhenReady, { once: true });
  })
  return true;
}

/** Watermark text: only the system name, no personal information. */
export function watermarkFor(_user?: unknown): string {
  return '寄生蟲學全能跑考模擬系統';
}
