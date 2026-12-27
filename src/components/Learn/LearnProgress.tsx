import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { Play, PenLine, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLearn } from '../../learn/context';
import { useWrittenRecords, useCardStates, cardDue, useLearnProgress } from '../../learn/userData';
import { getMyExamResults } from '../../lib/examResultsCache';
import { getAllQuestions } from '../../lib/questionCache';
import { matchSpecies } from '../../learn/match';
import { GROUP_ORDER, type SpeciesSummary } from '../../learn/types';

interface Stat { seen: number; right: number }
type Level = 'none' | 'weak' | 'shaky' | 'good';
const LEVELS: { id: Level; label: string; desc: string; cls: string }[] = [
  { id: 'none', label: '未考過', desc: '還沒作答過', cls: 'bg-[var(--ui-surface-2)] text-slate-500' },
  { id: 'weak', label: '常錯', desc: '答過 2 次以上，正確率低於 50%', cls: 'bg-[var(--ui-danger-tint)] text-rose-500' },
  { id: 'shaky', label: '不熟', desc: '正確率 50–79%，或只答過 1 次而且答錯', cls: 'bg-[var(--ui-warn-tint)] text-amber-500' },
  { id: 'good', label: '熟悉', desc: '正確率 80% 以上', cls: 'bg-[var(--ui-accent-tint)] text-emerald-500' },
];
function level(s?: Stat): Level {
  if (!s || s.seen === 0) return 'none';
  const acc = s.right / s.seen;
  if (s.seen >= 2 && acc < 0.5) return 'weak';
  return acc >= 0.8 ? 'good' : 'shaky';
}

/** Two kinds of mastery per species: 認圖 (exam photos) and 知識 (written questions). */
export function useMastery() {
  const { index } = useLearn();
  const { map: written, ready: wReady } = useWrittenRecords();
  const [exam, setExam] = useState<Map<string, Stat> | null>(null);
  const [bank, setBank] = useState<Map<string, any[]>>(new Map());
  useEffect(() => {
    if (!index) return;
    Promise.all([getMyExamResults(), getAllQuestions()]).then(([results, all]) => {
      const sp = new Map<string, string | null>();
      const byQ = new Map(all.map(q => [q.id, q]));
      const b = new Map<string, any[]>();
      for (const q of all) { const s = matchSpecies(q.answer, index); sp.set(q.id, s); if (s) { if (!b.has(s)) b.set(s, []); b.get(s)!.push(q); } }
      const m = new Map<string, Stat>();
      for (const r of results) for (const q of (r.questions || []) as any[]) {
        const g = r.gradedResults?.[q.id];
        if (g === undefined) continue;
        const s = sp.get(q.id) ?? matchSpecies((byQ.get(q.id) || q).answer || '', index);
        if (!s) continue;
        const cur = m.get(s) || { seen: 0, right: 0 };
        cur.seen++; if (g) cur.right++;
        m.set(s, cur);
      }
      setExam(m); setBank(b);
    }).catch(e => { console.error(e); setExam(new Map()); });
  }, [index]);
  const knowledge = useMemo(() => {
    const m = new Map<string, Stat>();
    for (const r of written.values()) for (const s of r.species) {
      const cur = m.get(s) || { seen: 0, right: 0 };
      cur.seen += 1; if (r.lastCorrect) cur.right += 1;
      m.set(s, cur);
    }
    return m;
  }, [written]);
  return { exam, knowledge, bank, ready: exam !== null && wReady };
}

export default function LearnProgress() {
  const { index } = useLearn();
  const { exam, knowledge, bank, ready } = useMastery();
  const { map: cards } = useCardStates();
  const progress = useLearnProgress();
  const navigate = useNavigate();
  const [axis, setAxis] = useState<'exam' | 'knowledge'>('exam');
  const [sel, setSel] = useState<Level>('weak');
  if (!index) return null;
  if (!ready) return <div className="min-h-[40vh] grid place-items-center"><Loader2 className="animate-spin text-brand-primary" /></div>;

  const stats = axis === 'exam' ? exam! : knowledge;
  const groups = new Map<Level, SpeciesSummary[]>(LEVELS.map(l => [l.id, []]));
  for (const s of index.species) groups.get(level(stats.get(s.id)))!.push(s);
  const chosen = groups.get(sel)!;
  const pct = (m: Map<string, Stat>, g: string) => {
    let seen = 0, right = 0;
    for (const s of index.species.filter(x => x.group === g)) { const v = m.get(s.id); if (v) { seen += v.seen; right += v.right; } }
    return seen ? Math.round((right / seen) * 100) : 0;
  };
  const radar = GROUP_ORDER.map(g => ({ group: g, 認圖: pct(exam!, g), 知識: pct(knowledge, g) }));
  const viewed = Object.keys(progress?.viewed || {}).length;
  const cardsLearned = [...cards.values()].filter(c => !cardDue(c)).length;

  const practiceExam = () => {
    const qs = chosen.flatMap(s => bank.get(s.id) || []);
    if (!qs.length) { toast.error('這一組在跑考題庫裡沒有照片'); return; }
    navigate('/exam', { state: { examMode: 'cram', questions: qs.sort(() => Math.random() - 0.5).slice(0, 50) } });
  };

  return (
    <div>
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">學習進度</h1>
      <p className="mt-1 text-[14px] text-slate-500">每種蟲分兩個分數：「認圖」來自跑考測驗，「知識」來自筆試題。認得出長相、卻不熟生活史的蟲，在這裡一眼就看得出來。</p>
      <dl className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
        {[['讀過的物種頁', `${viewed} / ${index.species.length}`], ['考過的物種（認圖）', `${[...exam!.keys()].length}`], ['答過的筆試題', `${[...knowledge.values()].reduce((a, s) => a + s.seen, 0)}`], ['已記住的速記卡', `${cardsLearned}`]].map(([k, v]) => (
          <div key={k} className="card p-4"><dt className="text-[12px] text-slate-500">{k}</dt><dd className="text-2xl font-bold text-ink tnum">{v}</dd></div>
        ))}
      </dl>

      <section className="mt-6 card p-4" aria-label="雷達圖">
        <h2 className="font-display text-lg font-bold text-ink px-1">各類別正確率：認圖 vs 知識</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="72%">
              <PolarGrid stroke="var(--ui-line)" />
              <PolarAngleAxis dataKey="group" tick={{ fill: 'var(--ui-muted)', fontSize: 13 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar name="認圖（跑考）" dataKey="認圖" stroke="#2B6FB0" fill="#2B6FB0" fillOpacity={0.25} />
              <Radar name="知識（筆試）" dataKey="知識" stroke="#C23A72" fill="#C23A72" fillOpacity={0.15} />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              <Tooltip formatter={(v: any) => `${v}%`} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="fam-h">
        <h2 id="fam-h" className="font-display text-2xl font-bold text-ink">依熟悉度分組</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="chip" aria-pressed={axis === 'exam'} onClick={() => setAxis('exam')}>認圖（跑考）</button>
          <button className="chip" aria-pressed={axis === 'knowledge'} onClick={() => setAxis('knowledge')}>知識（筆試）</button>
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
          {LEVELS.map(l => (
            <button key={l.id} onClick={() => setSel(l.id)} aria-pressed={sel === l.id} className={`option flex-col !gap-1 ${''}`}>
              <span className={`inline-flex h-6 px-2 rounded-md text-[12px] font-bold items-center ${l.cls}`}>{l.label}</span>
              <span className="text-2xl font-bold text-ink tnum">{groups.get(l.id)!.length}</span>
              <span className="text-[12px] text-slate-500">{l.desc}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={practiceExam} disabled={!chosen.length} className="btn btn-primary h-10"><Play size={16} />練這組的跑考題</button>
          <button onClick={() => navigate(`/learn/practice?ids=${chosen.map(s => s.id).join(',')}`)} disabled={!chosen.length} className="btn btn-secondary h-10"><PenLine size={16} />練這組的筆試題</button>
        </div>
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {chosen.map(s => {
            const e = exam!.get(s.id), k = knowledge.get(s.id);
            const bar = (st?: Stat) => st ? Math.round((st.right / st.seen) * 100) : null;
            return (
              <li key={s.id} className="rounded-xl border border-[var(--ui-line)] bg-surface px-4 py-3">
                <Link to={`/learn/s/${s.id}`} className="font-bold text-ink hover:underline">{s.zh}</Link>
                <span className="ml-1 text-[12px] text-slate-500"><i className="sci">{s.latin}</i></span>
                {[['認圖', e, '#2B6FB0'], ['知識', k, '#C23A72']].map(([label, st, color]: any) => (
                  <div key={label} className="mt-1.5 flex items-center gap-2 text-[12px] text-slate-500">
                    <span className="w-8">{label}</span>
                    <span className="flex-1 h-1.5 rounded-full bg-[var(--ui-line-2)] overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${bar(st) ?? 0}%`, background: color }} /></span>
                    <span className="w-16 text-right tnum">{st ? `${bar(st)}%（${st.seen}）` : '—'}</span>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
