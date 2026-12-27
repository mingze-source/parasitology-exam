import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, ChevronRight, PenLine, RotateCw, BookOpen } from 'lucide-react';
import toast from 'react-hot-toast';
import { getQuestions, useAsync } from '../../learn/api';
import { useLearn } from '../../learn/context';
import { recordWritten, useWrittenRecords } from '../../learn/userData';
import { shuffle } from '../../lib/shuffle';
import { Sci } from './RichText';
import { LoadingState } from './LearnLayout';
import type { WrittenQuestion } from '../../learn/types';

const KINDS: [string, string][] = [['national', '國考題'], ['predicted', '預測題']];
const KIND_NOTE: Record<string, string> = {
  national: '醫事檢驗師國考題（題庫原文＋官方答案），詳解為自編',
  predicted: '依國考出題規律自編的預測題',
};

function sameSet(a: string[], b: string[]) { return a.length === b.length && a.every(x => b.includes(x)); }

export default function WrittenPractice() {
  const { index, byId } = useLearn();
  const { data: all, loading } = useAsync(getQuestions, []);
  const { map: records } = useWrittenRecords();
  const [params, setParams] = useSearchParams();
  const species = params.get('species');
  const unit = params.get('unit');
  const ids = (params.get('ids') || '').split(',').filter(Boolean);
  const [kinds, setKinds] = useState<string[]>(['national', 'predicted']);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const [count, setCount] = useState(20);
  const [session, setSession] = useState<WrittenQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const byQid = useMemo(() => new Map<string, WrittenQuestion>((all || []).map(q => [q.id, q] as [string, WrittenQuestion])), [all]);
  const pool: WrittenQuestion[] = useMemo(() => (all || []).filter((q: WrittenQuestion) =>
    kinds.includes(q.kind) && (!species || q.species.includes(species)) && (!unit || q.unit === unit) && (!ids.length || q.species.some(x => ids.includes(x))) &&
    (!onlyWrong || (records.get(q.id) && !records.get(q.id)!.lastCorrect)) && (!onlyNew || !records.has(q.id))), [all, kinds, species, unit, ids.join(), onlyWrong, onlyNew, records]);

  if (loading || !all) return <LoadingState />;

  const start = () => {
    // keep follow-up questions ("承上題") right after the question they follow
    const picked = shuffle<WrittenQuestion>((pool as WrittenQuestion[]).filter(q => !q.context || !pool.some(p => p.id === q.context))).slice(0, count);
    const out: WrittenQuestion[] = [];
    const add = (q: WrittenQuestion) => { out.push(q); pool.filter(p => p.context === q.id).forEach(add); };
    picked.forEach(add);
    setSession(out); setI(0); setChosen([]); setSubmitted(false); setScore({ right: 0, total: 0 });
  };
  const q = session?.[i];

  const submit = async (choice?: string[]) => {
    if (!q) return;
    const ans = choice || chosen;
    if (!ans.length) return;
    setChosen(ans);
    setSubmitted(true);
    const ok = q.free || sameSet(ans, q.answer);
    setScore(s => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    try { await recordWritten(q.id, ok, q.species, q.unit); } catch { toast.error('作答紀錄沒有存到（請確認資料庫規則已發布）'); }
  };
  const next = () => { setI(x => x + 1); setChosen([]); setSubmitted(false); window.scrollTo({ top: 0 }); };

  if (session && q) {
    const multi = q.answer.length > 1 || /複選/.test(q.stem);
    const ok = submitted && (q.free || sameSet(chosen, q.answer));
    const ctx = q.context ? byQid.get(q.context) : null;
    const sp = [...q.species, ...q.related].map(id => byId.get(id)).filter(Boolean).slice(0, 6);
    return (
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between text-[13px] text-slate-500">
          <button onClick={() => setSession(null)} className="btn btn-quiet h-9 px-2">結束</button>
          <span className="tnum">第 {i + 1} / {session.length} 題・答對 {score.right}</span>
        </div>
        <article className="mt-3 card p-5 md:p-7">
          <p className="text-[12px] font-bold text-slate-500">{KINDS.find(k => k[0] === q.kind)?.[1]}・{q.source || q.label}</p>
          {ctx && <p className="mt-2 rounded-lg bg-[var(--ui-surface-2)] border border-[var(--ui-line-2)] p-3 text-[14px] text-slate-400"><span className="font-bold text-slate-500">前一題：</span><Sci text={ctx.stem} /></p>}
          <h2 className="mt-3 text-[18px] leading-relaxed text-ink font-medium"><Sci text={q.stem} />{multi && !/複選/.test(q.stem) && <span className="ml-1 text-[13px] text-amber-500">（複選）</span>}</h2>
          {/右圖|如圖|下圖/.test(q.stem) && <p className="mt-1 text-[12px] text-slate-500">原題附圖未收錄，請依文字作答。</p>}
          <ul className="mt-4 flex flex-col gap-2">
            {q.options.map(o => {
              const picked = chosen.includes(o.key);
              const right = q.free || q.answer.includes(o.key);
              const state = !submitted ? (picked ? 'picked' : '') : right ? 'right' : picked ? 'wrong' : '';
              return (
                <li key={o.key}>
                  <button disabled={submitted} onClick={() => multi ? setChosen(c => c.includes(o.key) ? c.filter(x => x !== o.key) : [...c, o.key]) : submit([o.key])}
                    className={`w-full text-left rounded-xl border-[1.5px] px-4 py-3 flex gap-3 items-start transition-colors ${state === 'right' ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-tint)]' : state === 'wrong' ? 'border-rose-500 bg-[var(--ui-danger-tint)]' : state === 'picked' ? 'border-ink' : 'border-[var(--ui-line)] hover:border-[var(--ui-strong)]'}`}>
                    <span className="shrink-0 w-7 h-7 rounded-lg bg-[var(--ui-label)] text-ink font-bold grid place-items-center text-[14px]">{o.key}</span>
                    <span className="flex-1 min-w-0">
                      <span className="text-[15.5px] text-ink"><Sci text={o.text} /></span>
                      {submitted && o.explain && <span className={`block mt-1 text-[13.5px] ${right ? 'text-emerald-500' : 'text-slate-500'}`}><Sci text={o.explain} /></span>}
                    </span>
                    {submitted && right && <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />}
                    {submitted && !right && picked && <XCircle size={20} className="text-rose-500 shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {multi && !submitted && <button onClick={() => submit()} disabled={!chosen.length} className="mt-4 btn btn-primary h-11">送出答案</button>}
          {submitted && (
            <div className="mt-5 flex flex-col gap-3" aria-live="polite">
              <p className={`font-bold text-lg ${ok ? 'text-emerald-500' : 'text-rose-500'}`}>{q.free ? '這題送分，選哪個都算對' : ok ? '答對了' : `答案是 ${q.answer.join('、')}`}</p>
              {q.core && <p className="rounded-xl bg-[var(--ui-warn-tint)] border border-[var(--ui-warn-line)] p-3 text-[15px] text-ink"><b>核心觀念：</b><Sci text={q.core} /></p>}
              {q.explain && <p className="text-[15px] leading-relaxed text-slate-400"><b className="text-ink">詳解：</b><Sci text={q.explain} /></p>}
              {q.note && <p className="text-[14px] text-rose-500"><b>註：</b><Sci text={q.note} /></p>}
              {sp.length > 0 && (
                <p className="text-[14px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1"><BookOpen size={15} />回到筆記：
                  {sp.map(s => <Link key={s!.id} to={`/learn/s/${s!.id}`} className="underline underline-offset-2 text-ink">{s!.zh}</Link>)}
                </p>
              )}
              <p className="text-[12px] text-slate-600">{KIND_NOTE[q.kind]}。</p>
              <button onClick={next} className="btn btn-primary h-11 self-start">{i + 1 < session.length ? <>下一題<ChevronRight size={18} /></> : '看結果'}</button>
            </div>
          )}
        </article>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">筆試題練習</h1>
      <p className="mt-1 text-[14px] text-slate-500">國考題、預測題的每個選項都有詳解。答完會連回對應的蟲。</p>
      {session && !q && (
        <div className="mt-5 card p-5">
          <p className="text-ink font-bold text-lg">這一輪答對 {score.right} / {score.total} 題</p>
          <div className="mt-3 flex gap-2"><button onClick={start} className="btn btn-primary h-10"><RotateCw size={16} />再來一輪</button><button onClick={() => { setOnlyWrong(true); setOnlyNew(false); setSession(null); }} className="btn btn-secondary h-10">只練答錯的</button></div>
        </div>
      )}
      <section className="mt-5 card p-5 flex flex-col gap-4" aria-label="出題設定">
        <div>
          <p className="text-[13px] font-bold text-slate-500 mb-2">題目來源</p>
          <div className="flex flex-wrap gap-2">{KINDS.map(([k, l]) => (
            <button key={k} className="chip" aria-pressed={kinds.includes(k)} onClick={() => setKinds(ks => ks.includes(k) ? ks.filter(x => x !== k) : [...ks, k])}>{l}<span className="chip-count">{all.filter(q => q.kind === k).length}</span></button>
          ))}</div>
        </div>
        <div>
          <p className="text-[13px] font-bold text-slate-500 mb-2">範圍</p>
          <div className="flex flex-wrap gap-2">
            <button className="chip" aria-pressed={!unit && !species} onClick={() => setParams(new URLSearchParams(), { replace: true })}>全部</button>
            {index?.units.map(u => <button key={u.id} className="chip" aria-pressed={unit === u.id} onClick={() => setParams(new URLSearchParams({ unit: u.id }), { replace: true })}>{u.title}</button>)}
            {species && <button className="chip" aria-pressed onClick={() => setParams(new URLSearchParams(), { replace: true })}>{byId.get(species)?.zh} ✕</button>}
            {ids.length > 0 && <button className="chip" aria-pressed onClick={() => setParams(new URLSearchParams(), { replace: true })}>學習進度選的 {ids.length} 種 ✕</button>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="chip" aria-pressed={onlyNew} onClick={() => { setOnlyNew(v => !v); setOnlyWrong(false); }}>只出沒做過的</button>
          <button className="chip" aria-pressed={onlyWrong} onClick={() => { setOnlyWrong(v => !v); setOnlyNew(false); }}>只出上次答錯的</button>
        </div>
        <div>
          <p className="text-[13px] font-bold text-slate-500 mb-2">題數</p>
          <div className="flex flex-wrap gap-2">{[10, 20, 30, 50].map(n => <button key={n} className="chip" aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={start} disabled={!pool.length} className="btn btn-primary btn-lg"><PenLine size={20} />開始（共 {Math.min(count, pool.length)} 題）</button>
          <span className="text-[13px] text-slate-500">符合條件 {pool.length} 題</span>
        </div>
      </section>
    </div>
  );
}
