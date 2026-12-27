import React from 'react';
import type { Run } from '../../learn/types';

// Genus names of the course; set once the index is loaded so binomials are italicised.
let GENUS_RE: RegExp | null = null;
export function setKnownGenera(genera: string[]) {
  const list = [...new Set(genera.filter(g => /^[A-Z][a-z]{2,}$/.test(g)))].sort((a, b) => b.length - a.length);
  if (!list.length) return;
  // "Plasmodium falciparum", "P. falciparum", "Taenia spp.", "Entamoeba"
  GENUS_RE = new RegExp(`\\b((?:${list.join('|')})(?:\\s+(?:spp?\\.|[a-zäöüé]{3,}))?|[A-Z]\\.\\s?[a-z]{4,})\\b`, 'g');
}

/** Italicises scientific names inside plain text. */
export function Sci({ text }: { text: string; key?: React.Key }) {
  if (!GENUS_RE || !text) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(GENUS_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(<i key={i} className="sci">{m[0]}</i>);
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

const KIND_CLASS: Record<string, string> = {
  key: 'text-[var(--learn-key)] font-bold',
  warn: 'text-rose-500 font-bold',
  note: 'text-amber-500 font-bold',
  ok: 'text-emerald-500 font-bold',
};

export function RichText({ runs, className }: { runs: Run[] | null | undefined; className?: string }) {
  if (!runs || !runs.length) return null;
  return (
    <span className={className}>
      {runs.map((r, i) => {
        const cls = [r.k ? KIND_CLASS[r.k] : '', r.b && !r.k ? 'font-bold text-ink' : '', r.i ? 'italic' : ''].filter(Boolean).join(' ');
        const inner = r.i ? r.t : <Sci text={r.t} />;
        return cls ? <span key={i} className={cls}>{inner}</span> : <React.Fragment key={i}>{inner}</React.Fragment>;
      })}
    </span>
  );
}

export const plain = (runs: Run[] | null | undefined) => (runs || []).map(r => r.t).join('');
