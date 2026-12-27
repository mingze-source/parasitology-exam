// Site-wide search for the learning zone: press "/" anywhere, results go
// straight to the section (章節／小節) that matches.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, Loader2 } from 'lucide-react';
import { getContent } from '../../learn/api';
import { useLearn } from '../../learn/context';
import { secId, unitNumber } from '../../learn/outline';
import type { SectionRef } from '../../learn/types';

interface Chunk { kind: 'species' | 'topic'; id: string; title: string; ref: SectionRef; text: string }
interface Hit { key: string; to: string; chapter: number; title: string; sub: string; snippet: string; score: number }

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');

function snippetAround(text: string, terms: string[]) {
  const flat = text.replace(/\s+/g, ' ');
  const low = flat.toLowerCase();
  let at = -1;
  for (const t of terms) { at = low.indexOf(t); if (at >= 0) break; }
  if (at < 0) return flat.slice(0, 60);
  const start = Math.max(0, at - 18);
  return (start > 0 ? '…' : '') + flat.slice(start, start + 64) + (start + 64 < flat.length ? '…' : '');
}

export function LearnSearch({ onNavigate }: { onNavigate?: () => void }) {
  const { index } = useLearn();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [chunks, setChunks] = useState<Chunk[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const load = () => {
    if (chunks || loading) return;
    setLoading(true);
    getContent<{ chunks: Chunk[] }>('search.json').then(d => setChunks(d.chunks)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))) {
        e.preventDefault(); input.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length || !index) return [];
    const out: Hit[] = [];
    const has = (s: string) => terms.every(t => s.includes(t));
    // Whole pages: species by any name, topics by title.
    for (const s of index.species) {
      const names = norm([s.zh, s.latin, ...s.aliases].join(' '));
      if (has(names) || terms.every(t => [s.zh, s.latin, ...s.aliases].some(n => n.toLowerCase().includes(t)))) {
        out.push({ key: `s-${s.id}`, to: `/learn/s/${s.id}`, chapter: unitNumber(index, s.unit), title: s.zh, sub: s.latin, snippet: `${s.group}・${s.family}`, score: 100 + (norm(s.zh).startsWith(terms[0]) ? 20 : 0) });
      }
    }
    for (const t of index.topics) {
      if (has(t.title.toLowerCase())) out.push({ key: `t-${t.id}`, to: `/learn/t/${t.id}`, chapter: unitNumber(index, t.unit), title: t.title, sub: '主題', snippet: '', score: 90 });
    }
    // Sections.
    for (const c of chunks || []) {
      const [page, ...rest] = c.title.split('｜');
      const sec = rest.join('｜');
      const titleLow = c.title.toLowerCase();
      const textLow = c.text.toLowerCase();
      if (!terms.every(t => titleLow.includes(t) || textLow.includes(t))) continue;
      const inTitle = terms.filter(t => titleLow.includes(t)).length;
      const freq = terms.reduce((n, t) => n + Math.min(5, textLow.split(t).length - 1), 0);
      const unit = c.kind === 'species' ? index.species.find(s => s.id === c.id)?.unit : index.topics.find(t => t.id === c.id)?.unit;
      out.push({
        key: `c-${c.kind}-${c.id}-${sec}`, to: `/learn/${c.kind === 'species' ? 's' : 't'}/${c.id}?sec=${secId(sec)}`,
        chapter: unit ? unitNumber(index, unit) : 0, title: sec, sub: page, snippet: snippetAround(c.text, terms), score: inTitle * 30 + freq,
      });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 12);
  }, [q, index, chunks]);

  useEffect(() => setSel(0), [q]);

  const go = (h: Hit) => { setOpen(false); setQ(''); input.current?.blur(); navigate(h.to); onNavigate?.(); };

  return (
    <div ref={box} className="relative w-full" role="search">
      <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-[var(--ui-field)] bg-surface focus-within:border-[var(--ui-accent)]">
        <Search size={16} className="text-slate-500 shrink-0" />
        <input ref={input} value={q} onChange={e => { setQ(e.target.value); setOpen(true); load(); }}
          onFocus={() => { load(); setOpen(true); }}
          onKeyDown={e => {
            // Keys that only pick an IME candidate (注音 / 拼音) belong to the IME
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, hits.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
            else if (e.key === 'Enter' && hits[sel]) go(hits[sel]);
            else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
          }}
          placeholder="搜尋蟲名、章節、主題… 按 /" aria-label="搜尋學習區" aria-expanded={open && !!q}
          className="flex-1 min-w-0 bg-transparent text-[14px] text-ink placeholder:text-slate-500 outline-none" />
        {loading && <Loader2 size={15} className="animate-spin text-slate-500" />}
        {q ? <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="清除搜尋" className="text-slate-500 hover:text-ink"><X size={15} /></button>
          : <kbd className="hidden sm:inline-grid place-items-center h-5 min-w-5 px-1 rounded border border-[var(--ui-field)] text-[11px] text-slate-500">/</kbd>}
      </label>
      {open && q.trim() && (
        <div className="absolute z-50 left-0 right-0 mt-2 max-h-[70vh] overflow-auto rounded-xl border border-[var(--ui-line)] bg-surface shadow-xl" role="listbox">
          {hits.length === 0 ? <p className="px-4 py-3 text-[14px] text-slate-500">{loading ? '載入中…' : '查無結果'}</p> : hits.map((h, i) => (
            <button key={h.key} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => go(h)}
              className={`w-full text-left px-4 py-2.5 border-b border-[var(--ui-line-3)] last:border-b-0 ${i === sel ? 'bg-[var(--ui-accent-tint)]' : ''}`}>
              <span className="flex items-baseline gap-2">
                <span className="shrink-0 text-[11px] font-bold text-[var(--learn-key)]">Ch{h.chapter}</span>
                <span className="font-bold text-[14px] text-ink truncate">{h.title}</span>
                <span className="text-[12px] text-slate-500 truncate">{h.sub}</span>
              </span>
              {h.snippet && <span className="block mt-0.5 pl-8 text-[12.5px] text-slate-500 truncate">{h.snippet}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
