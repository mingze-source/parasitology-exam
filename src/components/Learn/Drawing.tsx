import React from 'react';
import type { Block, Drawing } from '../../learn/types';

const ART = import.meta.glob('../../assets/morph/*.webp', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
const src = (pic: string) => ART[`../../assets/morph/${pic}.webp`];

const TEXT = 16, LINE = 21, GAP = 12, SIDE = 250, BAR = 40;
const width = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.56 : 1), 0);

/** Breaks a label into lines, after punctuation where there is a good place for it. */
function wrap(text: string, max = 14): string[] {
  if (width(text) <= max) return [text];
  let cut = 0, best = 0;
  const chars = [...text];
  for (let i = 1; i < chars.length; i++) {
    if (width(chars.slice(0, i).join('')) > max) break;
    if (/[，。、；：）]/.test(chars[i])) continue;
    if (/[A-Za-z0-9.–]/.test(chars[i]) && /[A-Za-z0-9.–]/.test(chars[i - 1])) continue;
    if (chars[i - 1] === '（') continue;
    cut = i;
    if (/[，；：、]/.test(chars[i - 1]) || chars[i] === '（') best = i;
  }
  const at = best > 3 ? best : cut || chars.length;
  return at >= chars.length ? [text] : [chars.slice(0, at).join('').trim(), ...wrap(chars.slice(at).join('').trim(), max)];
}

/** Puts the labels in one column, each as close to its own point as the others allow. */
function column(labels: Drawing['labels'], height: number) {
  const rows = labels.map(([x, y, text]) => ({ x, y, lines: wrap(text), top: 0 })).sort((a, b) => a.y - b.y);
  const size = (r: { lines: string[] }) => r.lines.length * LINE;
  const need = rows.reduce((n, r) => n + size(r) + GAP, 0);
  const full = Math.max(height, need);
  let from = 0;
  for (const r of rows) from = (r.top = Math.max(from, r.y + full / 2 - size(r) / 2)) + size(r) + GAP;
  let to = full;
  for (const r of [...rows].reverse()) to = (r.top = Math.min(r.top, to - size(r))) - GAP;
  return { rows, full };
}

function Picture({ block, children, w, h, className }: { block: Drawing; children: React.ReactNode; w: number; h: number; className: string }) {
  const { pic, bar } = block;
  const foot = bar ? BAR : 10;
  return (
    <svg viewBox={`${-block.w / 2} ${-h / 2} ${w} ${h + foot}`} className={className} role="img" aria-label={`${block.title}：${block.labels.map(l => l[2]).join('；')}`}>
      <image href={src(pic)} x={-block.w / 2} y={-block.h / 2} width={block.w} height={block.h} />
      {block.notes.map(([x, y, t]) => <text key={t} x={x} y={y} textAnchor="middle" className="drawing-note">{t}</text>)}
      {bar && <g transform={`translate(${-block.w / 2 + 16} ${h / 2 + 16})`}>
        <path d={`M0 -5V5M0 0H${bar[0]}M${bar[0]} -5V5`} className="drawing-bar" />
        <text x={bar[0] + 10} y={5} className="drawing-unit">{bar[1]}</text>
      </g>}
      {children}
    </svg>
  );
}

/** One picture with its features named: lines to the names where there is room, numbers on a phone. */
export function LabelledDrawing({ block }: { block: Drawing; key?: React.Key }) {
  const { rows, full } = column(block.labels, block.h);
  const left = block.w / 2 + 14;
  return (
    <figure className="drawing">
      <figcaption className="drawing-title">{block.title}</figcaption>
      <Picture block={block} w={block.w + SIDE} h={full} className="drawing-wide">
        {rows.map((r, i) => {
          const y = r.top - full / 2 + r.lines.length * LINE / 2;
          return (
            <g key={i}>
              <path d={`M${r.x} ${r.y}L${left - 6} ${y}`} className="drawing-halo" />
              <path d={`M${r.x} ${r.y}L${left - 6} ${y}`} className="drawing-line" />
              <circle cx={r.x} cy={r.y} r={3.4} className="drawing-dot" />
              {r.lines.map((t, n) => <text key={n} x={left} y={r.top - full / 2 + LINE * n + 16} fontSize={TEXT} className="drawing-label">{t}</text>)}
            </g>
          );
        })}
      </Picture>
      <div className="drawing-phone">
        <Picture block={block} w={block.w} h={block.h} className="w-full h-auto">
          {rows.map((r, i) => <g key={i}><circle cx={r.x} cy={r.y} r={11} className="drawing-pin" /><text x={r.x} y={r.y + 5} textAnchor="middle" className="drawing-no">{i + 1}</text></g>)}
        </Picture>
        <ol>{rows.map((r, i) => <li key={i}><b>{i + 1}</b>{r.lines.join('')}</li>)}</ol>
      </div>
    </figure>
  );
}

/** Pictures side by side, to compare one feature. */
export function DrawingGroup({ block }: { block: Extract<Block, { type: 'drawings' }>; key?: React.Key }) {
  const long = block.items.some(i => i.w > i.h * 2.2);
  return (
    <figure className="drawing drawing-group">
      <figcaption className="drawing-title">{block.title}</figcaption>
      <ul className={long ? 'drawing-long' : ''} style={{ '--n': block.items.length === 4 || block.items.length > 6 ? 4 : Math.min(3, block.items.length) } as React.CSSProperties}>
        {block.items.map(i => (
          <li key={i.pic}>
            <img src={src(i.pic)} width={i.w} height={i.h} alt="" loading="lazy" decoding="async" />
            <b>{i.name}</b>
            <span>{i.text}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
