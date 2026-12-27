import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RotateCw, Check, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import { getCards, useAsync } from '../../learn/api';
import { useLearn } from '../../learn/context';
import { cardDue, rateCard, useCardStates } from '../../learn/userData';
import { initState, intervalFor, review, type Rating } from '../../lib/fsrs';
import { toDate } from '../../lib/review';
import { RichText, Sci } from './RichText';
import { LoadingState } from './LearnLayout';
import type { Card } from '../../learn/types';

const RATINGS: { r: Rating; label: string; cls: string }[] = [
  { r: 1, label: '忘了', cls: 'border-rose-500 text-rose-500' },
  { r: 2, label: '有點難', cls: 'border-amber-500 text-amber-500' },
  { r: 3, label: '記得', cls: 'border-[var(--ui-accent)] text-brand-primary' },
  { r: 4, label: '太簡單', cls: 'border-blue-500 text-blue-500' },
];

function previewDays(prev: any, r: Rating) {
  if (r === 1) return '10 分鐘';
  const now = Date.now();
  const st = prev ? review({ s: prev.fsrsS, d: prev.fsrsD }, r, Math.max(0, (now - (toDate(prev.lastReviewAt)?.getTime() || now)) / 86400000)) : initState(r);
  const d = Math.min(365, Math.max(1, Math.round(intervalFor(st.s, 0.9))));
  return d >= 30 ? `${Math.round(d / 30)} 個月` : `${d} 天`;
}

export default function Flashcards() {
  const { byId } = useLearn();
  const { data, loading } = useAsync(getCards, []);
  const { map: states, ready } = useCardStates();
  const [params, setParams] = useSearchParams();
  const species = params.get('species');
  const term = params.get('term') || 'all';
  const [session, setSession] = useState<Card[] | null>(null);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);

  const pool = useMemo(() => (data?.cards || []).filter(c => (!species || c.species.includes(species)) && (term === 'all' || c.term === term)), [data, species, term]);
  const due = pool.filter(c => states.has(c.id) && cardDue(states.get(c.id)));
  const fresh = pool.filter(c => !states.has(c.id));
  const learned = pool.filter(c => states.has(c.id) && !cardDue(states.get(c.id)));

  if (loading || !ready) return <LoadingState />;

  const start = (cards: Card[]) => { setSession(cards); setPos(0); setFlipped(false); setDone(0); };
  const card = session?.[pos];

  const rate = async (r: Rating) => {
    if (!card) return;
    try { await rateCard(card.id, card.species, r); }
    catch { toast.error('進度沒有存到（請確認資料庫規則已發布），可以繼續練習'); }
    const next = [...session!];
    if (r === 1) next.push(card); // see it again at the end of this round
    setSession(next);
    setDone(d => d + 1);
    setPos(p => p + 1);
    setFlipped(false);
  };

  if (session && card) {
    const sp = card.species.map(id => byId.get(id)).filter(Boolean);
    return (
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between text-[13px] text-slate-500">
          <button onClick={() => setSession(null)} className="btn btn-quiet h-9 px-2">結束</button>
          <span className="tnum">第 {pos + 1} / {session.length} 張・已複習 {done}</span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-[var(--ui-line-2)] overflow-hidden"><div className="h-full bg-brand-primary" style={{ width: `${(pos / session.length) * 100}%` }} /></div>
        <button onClick={() => setFlipped(f => !f)} className="mt-5 w-full card p-6 md:p-8 text-left min-h-[280px] flex flex-col focus-visible:outline-2 focus-visible:outline-brand-primary" aria-live="polite">
          <span className="text-[12px] font-bold text-slate-500">{card.term === 'mid' ? '期中' : '期末'}・{card.section}{card.star ? '・⭐ 校內與國考都常考' : ''}</span>
          <span className="mt-1 text-[13px] text-slate-500">看到…</span>
          <span className="mt-1 font-display text-2xl md:text-3xl font-bold text-ink leading-snug"><Sci text={card.front} /></span>
          {flipped ? (
            <span className="mt-6 border-t border-[var(--ui-line-2)] pt-4 flex flex-col gap-3">
              <span><span className="block text-[13px] text-slate-500">立刻聯想</span><span className="text-[17px] text-ink leading-relaxed"><RichText runs={card.back} /></span></span>
              {card.why.length > 0 && <span><span className="block text-[13px] text-slate-500">為什麼／補充</span><span className="text-[15px] text-slate-400 leading-relaxed"><RichText runs={card.why} /></span></span>}
            </span>
          ) : (
            <span className="mt-auto pt-6 text-[14px] text-slate-500">先在心裡說出答案，再點一下翻面</span>
          )}
        </button>
        {flipped && (
          <>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {RATINGS.map(x => (
                <button key={x.r} onClick={() => rate(x.r)} className={`h-16 rounded-xl border-[1.5px] bg-surface font-bold text-[15px] flex flex-col items-center justify-center ${x.cls}`}>
                  {x.label}<span className="text-[11px] font-normal text-slate-500">{previewDays(states.get(card.id), x.r)}</span>
                </button>
              ))}
            </div>
            {sp.length > 0 && <p className="mt-3 text-[13px] text-slate-500">相關：{sp.map(s => <Link key={s!.id} to={`/learn/s/${s!.id}`} className="ml-1 underline underline-offset-2 text-ink">{s!.zh}</Link>)}</p>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">速記聯想卡</h1>
      <p className="mt-1 text-[14px] text-slate-500">正面是題目常出現的關鍵字，背面是要自動跳出的答案鏈。用 FSRS 記憶模型排複習時間，和錯題本同一套演算法。</p>
      {session && !card && (
        <div className="mt-5 card p-5 flex items-center gap-3"><Check className="text-emerald-500" /><p className="text-ink font-bold">這一輪複習完了，共 {done} 張。</p></div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        {[['all', '全部'], ['mid', '期中篇'], ['final', '期末篇']].map(([k, l]) => <button key={k} className="chip" aria-pressed={term === k} onClick={() => { const p = new URLSearchParams(params); p.set('term', k); setParams(p, { replace: true }); }}>{l}</button>)}
        {species && <button className="chip" aria-pressed onClick={() => { const p = new URLSearchParams(params); p.delete('species'); setParams(p, { replace: true }); }}>只看：{byId.get(species)?.zh} ✕</button>}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="card py-4"><dt className="text-[13px] text-slate-500">今天到期</dt><dd className="text-3xl font-bold text-amber-500 tnum">{due.length}</dd></div>
        <div className="card py-4"><dt className="text-[13px] text-slate-500">還沒學</dt><dd className="text-3xl font-bold text-ink tnum">{fresh.length}</dd></div>
        <div className="card py-4"><dt className="text-[13px] text-slate-500">已記住</dt><dd className="text-3xl font-bold text-emerald-500 tnum">{learned.length}</dd></div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <button disabled={!due.length && !fresh.length} onClick={() => start([...due, ...fresh.slice(0, Math.max(0, 20 - due.length))])} className="btn btn-primary btn-lg"><Layers size={20} />開始複習（{Math.min(due.length + fresh.length, Math.max(due.length, 20))} 張）</button>
        <button disabled={!pool.length} onClick={() => start([...pool].sort(() => Math.random() - 0.5))} className="btn btn-secondary btn-lg"><RotateCw size={18} />全部隨機翻一遍</button>
      </div>
      <p className="mt-4 text-[12px] text-slate-600">卡片出自自編筆記；題號如「113-2 #14」＝113 年第 2 次國考第 14 題。</p>
    </div>
  );
}
