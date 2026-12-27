import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Flag, ArrowLeftRight } from 'lucide-react';
import { getIndex } from '../../learn/api';
import { matchSpecies } from '../../learn/match';
import type { LearnIndex } from '../../learn/types';
import { ReportDialog } from './ReportDialog';

let indexPromise: Promise<LearnIndex | null> | null = null;
/** The learning-zone index, or null when the account cannot read it. */
export function useLearnIndexLite() {
  const [index, setIndex] = useState<LearnIndex | null>(null);
  useEffect(() => {
    if (!indexPromise) indexPromise = getIndex().catch(() => { indexPromise = null; return null; });
    let alive = true;
    indexPromise.then(i => alive && setIndex(i));
    return () => { alive = false; };
  }, []);
  return index;
}

/** Under an exam answer: open the species page, see look-alikes, or report the photo. */
export function QuestionLinks({ question, flagged = false, showSimilar = false }: {
  question: { id: string; answer: string; imageUrl: string }; flagged?: boolean; showSimilar?: boolean;
}) {
  const index = useLearnIndexLite();
  const [reporting, setReporting] = useState(false);
  const sid = index ? matchSpecies(question.answer, index) : null;
  const sp = sid ? index!.species.find(s => s.id === sid) : null;
  const similar = showSimilar && sp ? sp.similar.map(id => index!.species.find(s => s.id === id)).filter(Boolean).slice(0, 4) : [];
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
      {sp && <Link to={`/learn/s/${sp.id}`} className="inline-flex items-center gap-1 font-bold text-brand-primary hover:underline"><BookOpen size={14} />看這隻蟲</Link>}
      {similar.length > 0 && (
        <span className="inline-flex flex-wrap items-center gap-1 text-slate-500"><ArrowLeftRight size={13} />長得像：
          {similar.map(s => <Link key={s!.id} to={`/learn/compare?a=${sp!.id}&b=${s!.id}`} className="underline underline-offset-2 text-ink">{s!.zh}</Link>)}
        </span>
      )}
      <button type="button" onClick={() => setReporting(true)} className={`inline-flex items-center gap-1 ${flagged ? 'font-bold text-amber-500' : 'text-slate-500 hover:text-ink'}`}>
        <Flag size={13} fill={flagged ? 'currentColor' : 'none'} />{flagged ? '你考試中標記了這張：寫原因並送出' : '回報這張照片'}
      </button>
      {reporting && (
        <ReportDialog onClose={() => setReporting(false)}
          target={{ targetType: 'question', targetId: question.id, imageUrl: question.imageUrl, label: `跑考題：${question.answer}` }} />
      )}
    </div>
  );
}
