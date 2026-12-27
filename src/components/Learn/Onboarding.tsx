import React, { Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { CHANGELOG, LATEST_CHANGELOG, TOUR_VERSION } from '../../learn/changelog';
import { loadProgress, saveProgress } from '../../learn/userData';
import { LearnProvider, useLearn } from '../../learn/context';
import { DailyCard } from './LearnHome';
import { lazyPage } from '../../lib/lazyPage';

const TourPlayer = lazyPage(() => import('../../tour/Tour'));

/** The animated tour (src/tour), downloaded when someone opens it */
function Tour({ onClose }: { onClose: () => void }) {
  useEffect(() => { saveProgress({ tourVersion: TOUR_VERSION }); }, []);
  return <Suspense fallback={null}><TourPlayer onClose={onClose} /></Suspense>;
}

export function Changelog({ onClose }: { onClose: () => void }) {
  useEffect(() => { saveProgress({ seenChangelog: LATEST_CHANGELOG }); }, []);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="cl-title" className="fixed inset-0 z-[130] bg-[rgba(0,0,0,0.40)] grid place-items-center p-3" onClick={onClose}>
      <div className="card w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] text-slate-500">更新日誌</p>
            <h2 id="cl-title" className="font-display text-2xl font-bold text-ink">網站有新更新</h2>
            <p className="text-[13px] text-slate-500">本次已顯示更新公告，不會再自動彈出每日一蟲；仍可從首頁手動查看。</p>
          </div>
          <button onClick={onClose} className="btn btn-quiet w-9 h-9 px-0" aria-label="關閉"><X size={18} /></button>
        </div>
        {CHANGELOG.map(c => (
          <section key={c.id} className="mt-6 border-t border-[var(--ui-line-2)] pt-4">
            <p className="text-[13px] text-slate-500 tnum">{c.date}</p>
            <h3 className="font-display text-lg font-bold text-ink">{c.title}</h3>
            <ul className="mt-2 list-disc pl-5 flex flex-col gap-1 text-[14.5px] leading-relaxed text-slate-400">{c.items.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function DailyPopupInner({ onClose }: { onClose: () => void }) {
  const { index } = useLearn();
  if (!index) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="每日認識一種蟲" className="fixed inset-0 z-[130] bg-[rgba(0,0,0,0.35)] grid place-items-center p-3" onClick={onClose}>
      <div className="w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <DailyCard index={index} />
        <div className="mt-2 flex justify-end gap-2">
          <button onClick={() => { saveProgress({ dailyMutedUntil: Date.now() + 7 * 86400000 }); onClose(); }} className="btn btn-secondary h-9 px-3 text-[13px]">七天不再推送</button>
          <button onClick={onClose} className="btn btn-primary h-9 px-3 text-[13px]">關閉</button>
        </div>
      </div>
    </div>
  );
}

/** Decides what pops up on the home page: tour (first visit) → changelog (new update) → daily species. One per visit. */
export function HomePopups() {
  const [show, setShow] = useState<null | 'tour' | 'changelog' | 'daily'>(null);
  const location = useLocation();
  useEffect(() => {
    // Only on the home page, so a deep link (e.g. 看這隻蟲) is never interrupted
    if (location.pathname !== '/' || sessionStorage.getItem('home-popup-shown')) return;
    loadProgress().then(p => {
      sessionStorage.setItem('home-popup-shown', '1');
      if ((p.tourVersion || 0) < TOUR_VERSION) setShow('tour');
      else if (p.seenChangelog !== LATEST_CHANGELOG) setShow('changelog');
      else if (!p.dailyMutedUntil || p.dailyMutedUntil < Date.now()) setShow('daily');
    });
  }, [location.pathname]);
  // Let the footer link restart the tour
  useEffect(() => {
    const h = () => setShow('tour');
    const c = () => setShow('changelog');
    window.addEventListener('open-tour', h);
    window.addEventListener('open-changelog', c);
    return () => { window.removeEventListener('open-tour', h); window.removeEventListener('open-changelog', c); };
  }, []);
  if (show === 'tour') return <Tour onClose={() => setShow(null)} />;
  if (show === 'changelog') return <Changelog onClose={() => setShow(null)} />;
  if (show === 'daily' && location.pathname === '/') return <LearnProvider><DailyPopupInner onClose={() => setShow(null)} /></LearnProvider>;
  return null;
}

