import {Credit} from '../Gallery';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileText, Loader2, Pencil, PenLine, Play, PlayCircle, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLearn } from '../../learn/context';
import { loadUnitVideos, saveUnitVideos, useLearnProgress } from '../../learn/userData';
import { getAllQuestions } from '../../lib/questionCache';
import { matchSpecies } from '../../learn/match';
import { TERM_LABEL, UNIT_EN } from '../../learn/outline';
import type { SpeciesDoc, SpeciesSummary, WrittenQuestion } from '../../learn/types';
import { getQuestions, getSpecies } from '../../learn/api';
import { RichText, Sci } from './RichText';
import { SecureImage } from './SecureImage';
import { ChapterFooter, ChapterHero, NoteBox, SectionTitle, usePageOutline } from './Chapter';

export default function UnitPage() {
  const { id = '' } = useParams();
  const { index, byId, isAdmin } = useLearn();
  const progress = useLearnProgress();
  const navigate = useNavigate();
  const [bank, setBank] = useState<any[] | null>(null);
  const [video, setVideo] = useState('');
  const [videos, setVideos] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [docs, setDocs] = useState<SpeciesDoc[] | null>(null);
  const [qs, setQs] = useState<WrittenQuestion[] | null>(null);

  const n = index ? index.units.findIndex(u => u.id === id) : -1;
  const unit = index && n >= 0 ? index.units[n] : null;
  const sp = unit ? (unit.species.map(s => byId.get(s)).filter(Boolean) as SpeciesSummary[]) : [];
  const topics = unit && index ? index.topics.filter(t => t.unit === unit.id) : [];

  usePageOutline(unit ? [
    { id: 'sec-unit-overview', label: '本章重點' },
    ...(topics.length ? [{ id: 'sec-unit-topics', label: '主題頁' }] : []),
    ...(sp.length ? [{ id: 'sec-unit-species', label: '蟲種' }] : []),
    ...(sp.length ? [{ id: 'sec-unit-summary', label: '重點整理' }, { id: 'sec-unit-exam', label: '國考常考整理' }] : []),
    { id: 'sec-unit-practice', label: '練習' },
  ] : null);
  useEffect(() => {
    if (!unit || !unit.species.length) { setDocs([]); return; }
    let alive = true;
    setDocs(null);
    Promise.all(unit.species.map(s => getSpecies(s).catch(() => null))).then(d => alive && setDocs(d.filter(Boolean) as SpeciesDoc[]));
    getQuestions().then(q => alive && setQs(q)).catch(() => alive && setQs([]));
    return () => { alive = false; };
  }, [unit]);

  useEffect(() => { loadUnitVideos().then(v => { setVideos(v); setVideo(v[id] || ''); }); }, [id]);
  useEffect(() => {
    if (!index || !unit) return;
    setBank(null);
    getAllQuestions().then(all => setBank(all.filter(q => unit.species.includes(matchSpecies(q.answer, index) || '')))).catch(() => setBank([]));
  }, [index, unit]);
  useEffect(() => { if (unit) document.title = `第 ${n + 1} 章 ${unit.title}｜學習區`; return () => { document.title = '寄生蟲學跑考模擬器'; }; }, [unit, n]);

  if (!index) return null;
  if (!unit) return <p className="text-slate-500 py-10 text-center">找不到這個章節。<Link to="/learn" className="underline">回學習區首頁</Link></p>;

  const qCount = sp.reduce((a, s) => a + s.questions, 0);
  const cCount = sp.reduce((a, s) => a + s.cards, 0);
  const read = sp.filter(s => progress?.viewed?.[s.id]).length;
  const prev = index.units[n - 1], next = index.units[n + 1];

  return (
    <article key={unit.id}>
      <ChapterHero eyebrow={`Chapter ${n + 1} · ${TERM_LABEL[unit.term].zh}${unit.week ? ` · ${unit.week}` : ''}`} num={n + 1} title={unit.title} sub={UNIT_EN[unit.id]} />

      <SectionTitle id="sec-unit-overview" en="Key Concepts">本章重點</SectionTitle>
      <NoteBox tone="key" className="!mt-0">
        <ul className="list-disc pl-5 flex flex-col gap-2 marker:text-[var(--learn-key)]">
          {(unit.points || []).map(p => <li key={p.label}><Link to={`/learn/${p.page}`} className="font-bold text-ink hover:underline">{p.label}</Link>：<span className="text-slate-400"><RichText runs={p.runs} /></span></li>)}
        </ul>
        <p className={`text-[13px] text-slate-500 tnum ${unit.points?.length ? 'mt-4 pt-3 border-t border-[var(--ui-line)]' : ''}`}>本章有 {[sp.length && `${sp.length} 種蟲`, topics.length && `${topics.length} 個主題頁`, qCount && `${qCount} 題筆試題`, cCount && `${cCount} 張速記卡`, bank && bank.length && `${bank.length} 張跑考照片`].filter(Boolean).join('・')}{sp.length > 0 && `；已讀 ${read} / ${sp.length} 種蟲`}</p>
        {sp.length > 0 && <span className="mt-3 block h-1.5 rounded-full bg-[var(--ui-line-2)] overflow-hidden"><span className="block h-full bg-[var(--learn-key)] rounded-full" style={{ width: `${(read / sp.length) * 100}%` }} /></span>}
      </NoteBox>
      {editing ? (
        <div className="flex flex-wrap gap-2">
          <input value={video} onChange={e => setVideo(e.target.value)} placeholder="本章講解影片網址（YouTube 等）" className="flex-1 min-w-[240px] h-9 rounded-lg border border-[var(--ui-field)] bg-surface px-3 text-[13px] text-ink" />
          <button disabled={saving} onClick={async () => {
            setSaving(true);
            try { await saveUnitVideos({ ...videos, [unit.id]: video.trim() }); setVideos(v => ({ ...v, [unit.id]: video.trim() })); toast.success('影片連結已儲存'); setEditing(false); }
            catch { toast.error('儲存失敗'); } finally { setSaving(false); }
          }} className="btn btn-primary h-9 px-3 text-[13px]">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}儲存</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {videos[unit.id] && <a href={videos[unit.id]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[14px] font-bold text-brand-primary"><PlayCircle size={16} />看本章講解影片</a>}
          {isAdmin && <button onClick={() => setEditing(true)} className="btn btn-quiet h-8 px-2.5 text-[12.5px]"><Pencil size={14} />編輯本章影片連結</button>}
        </div>
      )}

      {topics.length > 0 && <>
        <SectionTitle id="sec-unit-topics" en="Topics">主題頁</SectionTitle>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {topics.map(t => (
            <li key={t.id}><Link to={`/learn/t/${t.id}`} className="card p-4 flex items-start gap-3 hover:border-[var(--ui-strong)] h-full">
              <FileText size={18} className="mt-0.5 text-[var(--learn-key)] shrink-0" />
              <span className="font-bold text-ink">{t.title}</span>
            </Link></li>
          ))}
        </ul>
      </>}

      {sp.length > 0 && <>
        <SectionTitle id="sec-unit-species" en="Parasites">蟲種</SectionTitle>
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {sp.map(s => (
            <li key={s.id}><Link to={`/learn/s/${s.id}`} className="card overflow-hidden flex flex-col h-full hover:border-[var(--ui-strong)]">
              {s.thumb ? <SecureImage file={s.thumb} alt={`${s.zh}照片`} fit="cover" className="aspect-[4/3]" /> : <span className="aspect-[4/3] bg-[var(--ui-label)]" />}
              <span className="p-3"><Credit file={s.thumb} short/>
                <span className="font-bold text-ink">{s.zh}{s.star && <span className="ml-0.5 text-[11px]">⭐</span>}{progress?.viewed?.[s.id] ? <span className="ml-1.5 text-[11px] font-bold text-[var(--learn-key)]">已讀</span> : null}</span>
                <span className="block text-[12.5px] text-slate-500 truncate"><i className="sci">{s.latin}</i></span>
              </span>
            </Link></li>
          ))}
        </ul>
      </>}

      {sp.length > 0 && <>
        <SectionTitle id="sec-unit-summary" en="Summary">重點整理</SectionTitle>
        {docs === null ? <p className="text-slate-500 text-[14px] flex items-center gap-2"><Loader2 size={15} className="animate-spin" />整理中…</p> : <SummaryTable docs={docs} />}
        <SectionTitle id="sec-unit-exam" en="High-Yield">國考常考整理</SectionTitle>
        {docs === null || qs === null ? <p className="text-slate-500 text-[14px] flex items-center gap-2"><Loader2 size={15} className="animate-spin" />整理中…</p> : <ExamFocus docs={docs} qs={qs} />}
      </>}

      <SectionTitle id="sec-unit-practice" en="Practice">練習</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Link to={`/learn/practice?unit=${unit.id}`} className="btn btn-secondary h-10"><PenLine size={16} />上完課練筆試題</Link>
        {sp.length > 0 && (
          <button disabled={!bank || bank.length === 0} onClick={() => navigate('/exam', { state: { examMode: 'cram', questions: [...bank!].sort(() => Math.random() - 0.5).slice(0, 50) } })} className="btn btn-primary h-10">
            {bank === null ? <Loader2 size={16} className="animate-spin" /> : <Play size={15} />}練本章跑考題{bank ? `（${bank.length}）` : ''}
          </button>
        )}
      </div>

      <nav aria-label="上一章與下一章" className="mt-14 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {prev ? <Link to={`/learn/u/${prev.id}`} className="card px-5 py-4 hover:border-[var(--ui-strong)]"><span className="text-[12px] text-slate-500 inline-flex items-center gap-1"><ChevronLeft size={13} />上一章 Ch{n}</span><span className="block mt-1 font-bold text-ink">{prev.title}</span></Link> : <span />}
        {next ? <Link to={`/learn/u/${next.id}`} className="card px-5 py-4 text-right hover:border-[var(--ui-strong)]"><span className="text-[12px] text-slate-500 inline-flex items-center gap-1">下一章 Ch{n + 2}<ChevronRight size={13} /></span><span className="block mt-1 font-bold text-ink">{next.title}</span></Link> : <span />}
      </nav>
      <ChapterFooter />
    </article>
  );
}

/** One row per species: its 速覽 card in one line (主題｜必記要點, like a chapter summary table). */
function SummaryTable({ docs }: { docs: SpeciesDoc[] }) {
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-[var(--ui-line)]">
        <table className="learn-table w-full min-w-[560px] border-collapse text-[13.5px] leading-relaxed">
          <thead><tr><th scope="col" className="text-left px-3 py-2.5 w-[140px]">蟲種</th><th scope="col" className="text-left px-3 py-2.5">必記要點</th></tr></thead>
          <tbody>
            {docs.map((d, i) => {
              const entries = Object.entries(d.quick);
              return (
                <tr key={d.id} className={`border-t border-[var(--ui-line)] ${i % 2 ? 'bg-[var(--ui-surface-2)]' : ''}`}>
                  <th scope="row" className="text-left px-3 py-2.5 align-top font-bold">
                    <Link to={`/learn/s/${d.id}`} className="text-ink hover:underline">{d.zh}</Link>{d.star && <span className="text-[10px]">⭐</span>}
                    <span className="block text-[11.5px] font-normal text-slate-500"><i className="sci">{d.latin}</i></span>
                  </th>
                  <td className="px-3 py-2.5 align-top text-slate-400">
                    {entries.length ? entries.map(([k, v], j) => <span key={k}>{j > 0 && '；'}<b className="text-ink font-semibold">{k}</b> <Sci text={v} /></span>)
                      : d.stars[0] ? <RichText runs={d.stars[0].runs} /> : <span className="text-slate-600">見蟲種頁</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-slate-600">取自各蟲種頁的速覽卡。</p>
    </>
  );
}

/** The line of a species' 速覽 card that helps most in an exam. */
function QuickPoint({ doc }: { doc: SpeciesDoc }) {
  const key = ['辨識重點', '傳播', '疾病'].find(k => doc.quick[k]) || Object.keys(doc.quick)[0];
  return key ? <span className="text-slate-400">：{key}：<Sci text={doc.quick[key]} /></span> : null;
}

/** Which species of this chapter show up most in 國考, with each one's first ⭐ point. */
function ExamFocus({ docs, qs }: { docs: SpeciesDoc[]; qs: WrittenQuestion[] }) {
  const rows = docs.map(d => {
    const mine = qs.filter(q => q.species.includes(d.id));
    return {
      d,
      national: mine.filter(q => q.kind === 'national').length,
      star: d.stars[0],
    };
  }).filter(r => r.national > 0).sort((a, b) => b.national - a.national);
  if (!rows.length) return <p className="text-slate-500 text-[14px]">題庫裡還沒有對到這一章蟲種的考題。</p>;
  return (
    <NoteBox tone="exam" label="國考常考整理 High-Yield：依國考出題數排序" className="!mt-0">
      <ul className="list-disc pl-5 flex flex-col gap-2 marker:text-[#D99A2B]">
        {rows.map(r => (
          <li key={r.d.id}>
            <Link to={`/learn/s/${r.d.id}?sec=sec-exam`} className="font-bold text-ink hover:underline">{r.d.zh}</Link>
            <span className="text-[13px] text-slate-500 tnum">（國考 {r.national} 題）</span>
            {r.star ? <span className="text-slate-400">：<RichText runs={r.star.runs} /></span> : <QuickPoint doc={r.d} />}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-slate-500">題數取自學習區題庫（國考歷屆題）；後面是該蟲筆記第一個 ⭐ 重點，沒有 ⭐ 的列出速覽卡的重點。</p>
    </NoteBox>
  );
}
