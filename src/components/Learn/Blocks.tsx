import {PhotoGrid} from '../Gallery';
import {lookup} from '../../catalog';
import React, { createContext, useContext, useState } from 'react';
import { EyeOff, Eye, Images, Tag } from 'lucide-react';
import type { Block, Hotspot, Run } from '../../learn/types';
import { RichText, Sci, plain } from './RichText';
import { SecureImage } from './SecureImage';
import { SourceLabel } from './SourceLabel';
import { FigureViewer, type ViewerItem } from './FigureViewer';
import { NoteBox } from './Chapter';
import { DrawingGroup, LabelledDrawing } from './Drawing';

/** Per-page photo preferences: hidden photos (我的圖鑑) and hotspots. */
export interface PhotoPrefs {
  hidden: Set<string>;
  manage: boolean;
  toggleHidden?: (file: string) => void;
  hotspots: Record<string, Hotspot[]>;
  highlightColumn?: string | null;
  title?: string;
}
export const PhotoPrefsContext = createContext<PhotoPrefs>({ hidden: new Set(), manage: false, hotspots: {} });

function figureKind(caption: string) {
  if (/圖譜原版面/.test(caption)) return 'atlas';
  if (/(?:本|自編)筆記(?:繪製|重繪)|示意/.test(caption)) return 'drawn';
  return 'photo';
}

export function FigureBlock({ block }: { block: Extract<Block, { type: 'figure' }>; key?: React.Key }) {
  const prefs = useContext(PhotoPrefsContext);
  const [viewer, setViewer] = useState<number | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const caption = block.caption || '';
  const title = caption.replace(/^圖\s*[\d-]+\s*/, '').replace(/（來源[:：].*$|（(?:本|自編)筆記.*$/, '').trim();
  if (!block.file) {
    return caption ? <p className="my-3 text-[13px] text-slate-500">（{caption}）</p> : null;
  }
  const kind = figureKind(caption);
  const tiles = block.tiles || [];
  const items: ViewerItem[] = tiles.length
    ? tiles.map(t => ({ file: t.file, title: `${title}｜照片 ${t.label}`, caption, source: block.source, hotspots: prefs.hotspots[t.file] }))
    : [{ file: block.file, title, caption, source: block.source, hotspots: prefs.hotspots[block.file] }];
  const visible = items.map((it, n) => ({ it, n })).filter(({ it }) => showHidden || prefs.manage || !prefs.hidden.has(it.file));
  const hiddenCount = items.filter(it => prefs.hidden.has(it.file)).length;

  return (
    <figure className="my-6 rounded-xl border border-[var(--ui-line)] bg-surface p-3 sm:p-4">
      {tiles.length ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
          {visible.map(({ it, n }) => {
            const t = tiles[n];
            const isHidden = prefs.hidden.has(it.file);
            const spots = prefs.hotspots[it.file]?.length || 0;
            return (
              <div key={t.file} className={`relative group ${isHidden ? 'opacity-40' : ''}`}>
                <button onClick={() => setViewer(n)} className="block w-full rounded-lg overflow-hidden border border-[var(--ui-line)] focus-visible:outline-2 focus-visible:outline-brand-primary" aria-label={`放大照片 ${t.label}`}>
                  <SecureImage file={t.file} alt={`${title} 照片 ${t.label}`} fit="cover" className="aspect-square" />
                </button>
                <span className="pointer-events-none absolute left-1.5 top-1.5 min-w-6 h-6 px-1.5 rounded-md bg-[#1F3A5F] text-[#FFFFFF] text-[12px] font-bold grid place-items-center">{t.label}</span>
                {spots > 0 && <span className="pointer-events-none absolute right-1.5 top-1.5 h-6 px-1.5 rounded-md bg-[var(--ui-accent)] text-[#FFFFFF] text-[11px] font-bold inline-flex items-center gap-1" title="有特徵標註"><Tag size={11} />{spots}</span>}
                {prefs.manage && prefs.toggleHidden && (
                  <button onClick={() => prefs.toggleHidden!(it.file)} className="absolute right-1.5 bottom-1.5 h-7 px-2 rounded-md bg-surface/95 border border-[var(--ui-line)] text-[12px] font-bold text-ink inline-flex items-center gap-1">
                    {isHidden ? <><Eye size={13} />顯示</> : <><EyeOff size={13} />隱藏</>}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : kind === 'atlas' ? (
        <button onClick={() => setViewer(0)} className={`flex items-center gap-3 w-full sm:w-auto text-left rounded-xl border border-[var(--ui-line)] bg-surface p-2 pr-4 hover:border-[var(--ui-strong)] ${prefs.hidden.has(block.file) && !prefs.manage ? 'hidden' : ''}`}>
          <SecureImage file={block.file} alt={title} fit="cover" className="w-20 h-24 rounded-md shrink-0" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-ink"><Images size={15} />圖譜原版面</span>
            <span className="block text-[12px] text-slate-500 mt-0.5">點開放大，可縮放到原始尺寸</span>
          </span>
        </button>
      ) : (
        <button onClick={() => setViewer(0)} className="block w-full max-w-2xl rounded-xl border border-[var(--ui-line)] overflow-hidden bg-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-brand-primary" aria-label={`放大：${title}`}>
          <SecureImage file={block.file} alt={title} className="w-full" imgClassName="max-h-[460px]"
            fit="contain" />
          <span className="sr-only">放大</span>
        </button>
      )}
      <figcaption className="mt-2">
        <FigCaption text={caption.replace(/（來源[:：][^）]*）\s*$/, '').replace(/（(?:本|自編)筆記[^）]*）\s*$/, '')} />
        <SourceLabel source={block.source} className="mt-0.5" />
        {hiddenCount > 0 && !prefs.manage && (
          <button onClick={() => setShowHidden(s => !s)} className="mt-1 text-[12px] text-slate-500 underline underline-offset-2">{showHidden ? '收起已隱藏的照片' : `另有 ${hiddenCount} 張你隱藏的照片`}</button>
        )}
      </figcaption>
      {viewer !== null && (
        <FigureViewer items={items} start={viewer} onClose={() => setViewer(null)} hidden={prefs.hidden} onToggleHidden={prefs.toggleHidden} />
      )}
    </figure>
  );
}

function FigCaption({ text }: { text: string }) {
  const m = text.match(/^(圖\s*[\d-]+(?:\s*[A-Z])?)\s*(.*)$/s);
  return (
    <span className="block text-[13.5px] leading-relaxed text-slate-400">
      {m ? <><b className="text-[var(--learn-key)] mr-1">{m[1]}</b><Sci text={m[2]} /></> : <Sci text={text} />}
    </span>
  );
}

function calloutTone(title: string, tone: 'info' | 'warn'): 'key' | 'caution' | 'clinical' | 'exam' {
  if (/口訣|國考|考點|考古|常考|必考|⭐/.test(title)) return 'exam';
  if (tone === 'warn' || /注意|陷阱|易錯|小心|差異/.test(title)) return 'caution';
  if (/臨床|病例|治療|症狀/.test(title)) return 'clinical';
  return 'key';
}

function Table({ block }: { block: Extract<Block, { type: 'table' }>; key?: React.Key }) {
  const { highlightColumn } = useContext(PhotoPrefsContext);
  const [head, ...rows] = block.header ? block.rows : [null, ...block.rows];
  const hi = head && highlightColumn ? head.findIndex(c => plain(c as Run[]).startsWith(highlightColumn)) : -1;
  return (
    <div className="my-5 overflow-x-auto rounded-xl border border-[var(--ui-line)]">
      <table className="learn-table w-full text-[13.5px] leading-relaxed border-collapse min-w-[520px]">
        {head && (
          <thead>
            <tr>
              {head.map((c, j) => <th key={j} scope="col" className={`text-left font-bold px-3 py-2.5 align-bottom ${j === hi ? 'bg-[#E8A33D] text-[#1B1B1B]' : ''}`}><RichText runs={(c || []).map(r => ({ ...r, k: undefined, b: undefined }))} /></th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-t border-[var(--ui-line-2)] odd:bg-[var(--ui-surface-2)]">
              {row.map((c, j) => (
                j === 0
                  ? <th key={j} scope="row" className="text-left font-bold text-ink px-3 py-2 align-top"><RichText runs={c} /></th>
                  : <td key={j} className={`px-3 py-2 align-top text-slate-400 ${j === hi ? 'bg-[var(--learn-mark)] text-ink' : ''}`}><RichText runs={c} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  const photos = blocks.filter(b=>b.type==='figure' && lookup(b.file)).map(b=>lookup((b as any).file)!);
  const prefs = useContext(PhotoPrefsContext);
  const [viewing, setViewing] = useState<{ items: ViewerItem[]; start: number } | null>(null);
  if (photos.length) {
    const spots = (file: string) => prefs.hotspots[file]?.length || 0;
    // Photos with feature markers come first, so they are on the first page of the grid
    const visible = photos.filter(q => prefs.manage || !prefs.hidden.has(q.file))
      .sort((a, b) => Number(spots(b.file) > 0) - Number(spots(a.file) > 0));
    const open = (file: string) => {
      const items = visible.map(q => {
        const block = blocks.find(b => b.type === 'figure' && b.file === q.file) as Extract<Block, { type: 'figure' }>;
        return { file: q.file, title: q.answer, caption: block?.caption, source: block?.source, hotspots: prefs.hotspots[q.file] };
      });
      setViewing({ items, start: items.findIndex(x => x.file === file) });
    };
    return <><PhotoGrid photos={visible} per={6} hidden={prefs.hidden} toggle={prefs.manage?prefs.toggleHidden:undefined} spots={spots} onShow={q => open(q.file)}/>
      {viewing && <FigureViewer items={viewing.items} start={viewing.start} onClose={() => setViewing(null)} hidden={prefs.hidden} onToggleHidden={prefs.toggleHidden} />}
      <Blocks blocks={blocks.filter(b=>b.type!=='figure'||!lookup(b.file))}/></>
  }
  const out: React.ReactNode[] = [];
  let list: Run[][] = [];
  const flush = (key: string) => {
    if (!list.length) return;
    out.push(
      <ul key={`ul-${key}`} className="my-3 flex flex-col gap-1.5 pl-5 list-disc marker:text-[var(--ui-strong)]">
        {list.map((runs, i) => <li key={i} className="text-[15px] leading-[1.8] text-slate-400"><RichText runs={runs} /></li>)}
      </ul>,
    );
    list = [];
  };
  blocks.forEach((b, i) => {
    if (b.type === 'li') { list.push(b.runs); return; }
    flush(String(i));
    const nx = blocks[i + 1];
    // 辨識卡: drawing beside its key points, as laid out in the notes.
    if (b.type === 'figure' && nx && nx.type === 'callout' && nx.card) {
      const t = plain(nx.title);
      out.push(
        <div key={i} className="my-6 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start [&>figure]:my-0">
          <FigureBlock block={b} />
          <NoteBox tone="key" label={t || '辨識重點'} className="!my-0 [&_p]:my-1.5 [&_ul]:my-1.5">
            <Blocks blocks={nx.blocks} />
          </NoteBox>
        </div>,
      );
      return;
    }
    if (b.type === 'callout' && b.card && i > 0 && blocks[i - 1].type === 'figure') return;
    if (b.type === 'p') out.push(<p key={i} className="my-3 text-[15px] leading-[1.85] text-slate-400"><RichText runs={b.runs} /></p>);
    else if (b.type === 'h3') out.push(<h4 key={i} className="mt-7 mb-2 font-display text-[17px] font-bold text-[var(--learn-key)]"><RichText runs={b.runs.map(r => ({ ...r, k: undefined }))} /></h4>);
    else if (b.type === 'table') out.push(<Table key={i} block={b} />);
    else if (b.type === 'figure') out.push(<FigureBlock key={i} block={b} />);
    else if (b.type === 'drawing') out.push(<LabelledDrawing key={i} block={b} />);
    else if (b.type === 'drawings') out.push(<DrawingGroup key={i} block={b} />);
    else if (b.type === 'callout') {
      const t = plain(b.title);
      out.push(
        <NoteBox key={i} tone={calloutTone(t, b.tone)} label={t || undefined} className="[&_p]:my-1.5 [&_ul]:my-1.5">
          <Blocks blocks={b.blocks} />
        </NoteBox>,
      );
    }
  });
  flush('end');
  return <>{out}</>;
}
