import {Credit} from '../Gallery';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shuffle, CalendarDays, PenLine, Star, Clock, BookOpen, Microscope, MessageCircle, ScanSearch } from 'lucide-react';
import { useLearn } from '../../learn/context';
import { SecureImage } from './SecureImage';
import { useLearnNotes, useLearnProgress } from '../../learn/userData';
import Drawing from '../Drawing';
import { TERM_LABEL, UNIT_EN } from '../../learn/outline';
import type { LearnIndex, SpeciesSummary } from '../../learn/types';

/** Same species for everyone on a given day; "換一種" steps through the list. */
export function dailySpecies(index: LearnIndex, offset = 0): SpeciesSummary {
  const d = new Date();
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const pool = index.species.filter(s => s.thumb && s.group !== '節肢動物');
  let h = key;
  h = ((h ^ 61) ^ (h >>> 16)) * 9; h ^= h >>> 4; h *= 0x27d4eb2d; h ^= h >>> 15;
  return pool[(Math.abs(h) + offset) % pool.length];
}

export function DailyCard({ index, compact = false }: { index: LearnIndex; compact?: boolean }) {
  const [offset, setOffset] = useState(0);
  const sp = dailySpecies(index, offset);
  return (
    <section className="card overflow-hidden grid grid-cols-[120px_minmax(0,1fr)] sm:grid-cols-[160px_minmax(0,1fr)]" aria-labelledby="daily-h" data-tour="daily">
      {sp.thumb && <SecureImage file={sp.thumb} alt={`${sp.zh}照片`} fit="cover" className="h-full min-h-[140px]" />}
      <div className="p-4 sm:p-5 flex flex-col">
        <Credit file={sp.thumb} short/><p id="daily-h" className="text-[12px] font-bold text-brand-primary flex items-center gap-1.5"><CalendarDays size={14} />每日認識一種蟲</p>
        <p className="mt-1 font-display text-2xl font-bold text-ink">{sp.zh}</p>
        <p className="text-[14px] text-slate-400"><i className="sci">{sp.latin}</i>・{sp.group}・{sp.family}</p>
        {!compact && sp.stages.length > 0 && <p className="mt-1 text-[13px] text-slate-500 truncate">形態：{sp.stages.slice(0, 4).join('、')}</p>}
        <div className="mt-auto pt-3 flex flex-wrap gap-2">
          <Link to={`/learn/s/${sp.id}`} className="btn btn-primary h-9 px-3 text-[13px]"><BookOpen size={15} />看這隻</Link>
          <button onClick={() => setOffset(o => o + 1)} className="btn btn-quiet h-9 px-3 text-[13px]"><Shuffle size={15} />換一種</button>
        </div>
      </div>
    </section>
  );
}

function SpeciesChip({ s }: { s: SpeciesSummary; key?: React.Key }) {
  return (
    <Link to={`/learn/s/${s.id}`} className="group flex items-center gap-2 rounded-lg border border-[var(--ui-line)] bg-surface pr-3 hover:border-[var(--ui-strong)] overflow-hidden">
      {s.thumb ? <SecureImage file={s.thumb} alt="" fit="cover" className="w-10 h-10 shrink-0" /> : <span className="w-10 h-10 bg-[var(--ui-label)] shrink-0" />}
      <span className="text-[13.5px] font-medium text-ink">{s.zh}<Credit file={s.thumb} short/>{s.star && <span className="ml-0.5 text-[11px]">⭐</span>}</span>
    </Link>
  );
}

export default function LearnHome() {
  const { index, byId } = useLearn();
  const progress = useLearnProgress();
  const { map: notes } = useLearnNotes();

  const recent = useMemo(() => Object.entries(progress?.viewed || {}).sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter(Boolean).slice(0, 6) as SpeciesSummary[], [progress, byId]);
  const keyReview = [...notes.values()].filter(n => n.keyReview).map(n => byId.get(n.speciesId)).filter(Boolean) as SpeciesSummary[];
  if (!index) return null;
  const mid = index.units.filter(u => u.term === 'mid').length;
  const chips = [
    `${index.units.length} 章`, `期中 ${mid} 章`, `期末 ${index.units.length - mid} 章`,
    `${index.counts.species} 種蟲`, `${index.counts.figures} 張圖`, `${index.counts.questions} 題筆試題`, `${index.counts.cards} 張速記卡`,
  ];

  return (
    <div className="flex flex-col gap-10">
      <header className="learn-hero has-model rounded-2xl px-6 pt-8 pb-8 md:px-10 md:pt-10 md:pb-10 relative overflow-hidden">
        <Drawing unit="flagellate" className="learn-hero-model" />
        <h1 className="relative font-display text-4xl md:text-5xl font-bold text-ink sm:pr-[220px]">寄生蟲學 重點整理</h1>
        <p className="relative mt-3 max-w-xl text-[16px] leading-relaxed text-slate-400 sm:pr-10">
          照正課進度分成 {index.units.length} 章，一種蟲一頁：形態、生活史、致病、診斷治療和考點都在同一頁，跑考題、筆試題、速記卡都連得回來。
        </p>
        <p className="relative mt-3 max-w-xl text-[14px] font-medium text-slate-500 tnum sm:pr-10">{chips.join('、')}。按 / 可以全站搜尋。</p>
        <div className="relative mt-6 flex flex-wrap gap-2 learn-hero-actions">
          <Link to={`/learn/u/${index.units[0].id}`} className="btn btn-primary"><BookOpen size={16} />從第 1 章開始讀</Link>
          <Link to="/learn/library" className="btn btn-secondary"><Microscope size={16} />打開圖鑑</Link>
          <Link to="/learn/identify" className="btn btn-secondary"><ScanSearch size={16} />拍照辨識</Link>
          <Link to="/learn/practice" className="btn btn-secondary"><PenLine size={16} />練筆試題</Link>
          <Link to="/learn/tutor" className="btn btn-secondary"><MessageCircle size={16} />問 AI 助教</Link>
        </div>
      </header>

      <DailyCard index={index} />

      {(recent.length > 0 || keyReview.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recent.length > 0 && (
            <div className="card p-4">
              <h2 className="text-[13px] font-bold text-slate-500 flex items-center gap-1.5 mb-3"><Clock size={14} />最近看過</h2>
              <div className="flex flex-wrap gap-2">{recent.map(s => <SpeciesChip key={s.id} s={s} />)}</div>
            </div>
          )}
          {keyReview.length > 0 && (
            <div className="card p-4">
              <h2 className="text-[13px] font-bold text-amber-500 flex items-center gap-1.5 mb-3"><Star size={14} fill="currentColor" />我的重點複習</h2>
              <div className="flex flex-wrap gap-2">{keyReview.map(s => <SpeciesChip key={s.id} s={s} />)}</div>
            </div>
          )}
        </section>
      )}

      {(['mid', 'final'] as const).map(term => (
        <section key={term} aria-labelledby={`term-${term}`}>
          <h2 id={`term-${term}`} className="mb-4 font-display text-2xl font-bold text-ink">{TERM_LABEL[term].zh}</h2>
          <ol className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {index.units.map((u, n) => {
              if (u.term !== term) return null;
              const sp = u.species.map(id => byId.get(id)).filter(Boolean) as SpeciesSummary[];
              const topics = index.topics.filter(t => t.unit === u.id);
              const read = sp.filter(s => progress?.viewed?.[s.id]).length;
              return (
                <li key={u.id}>
                  <Link to={`/learn/u/${u.id}`} className="card p-4 h-full flex gap-3 hover:border-[var(--learn-key)] transition-colors">
                    <Drawing unit={u.id} className="shrink-0 w-[76px] h-[76px] -ml-1 self-center" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-ink leading-snug"><span className="tnum text-[var(--learn-key)]">{n + 1}</span>　{u.title}</span>
                      <span className="block text-[12.5px] text-slate-500">{UNIT_EN[u.id]}</span>
                      <span className="block mt-1.5 text-[12px] text-slate-500 tnum">{[u.week, sp.length && `${sp.length} 種蟲`, topics.length && `${topics.length} 主題`].filter(Boolean).join('・')}</span>
                      {sp.length > 0 && <span className="mt-2 block h-1 rounded-full bg-[var(--ui-line-2)] overflow-hidden" title={`已讀 ${read} / ${sp.length}`}><span className="block h-full bg-[var(--learn-key)]" style={{ width: `${(read / sp.length) * 100}%` }} /></span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <p className="text-[12px] text-slate-600">週次取自專案中各週上課筆記的檔名。<Link to="/learn/sources" className="underline underline-offset-2 ml-1">參考資料與圖片來源</Link></p>
    </div>
  );
}
