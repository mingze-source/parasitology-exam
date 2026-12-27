// All 84 drawings on one page, in course order.
import React from 'react';
import { Link } from 'react-router-dom';
import { useLearn } from '../../learn/context';
import { FIGURES } from '../../lab/art';
import { PORTRAITS, portraitSrc } from '../../lib/portraits';

export default function Portraits() {
  const { byId } = useLearn();
  return (
    <div>
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">{PORTRAITS.length} 種蟲的插圖</h1>
      <p className="mt-1 text-[14px] text-slate-500">每張圖都畫出辨識特徵，畫法和章節插圖相同。點圖可以看那一種蟲的完整筆記。</p>
      <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {PORTRAITS.map(t => {
          const unit = byId.get(t.species)?.unit ?? (t.id === 'eurytrema' ? 'liverint' : 'tissnema');
          const body = <>
            <span className="plate aspect-square !rounded-none" data-tone={FIGURES[unit]?.tone ?? 'teal'}><img src={portraitSrc(t.id)} alt="" loading="lazy" width={448} height={448} draggable={false} className="h-auto w-[86%]" /></span>
            <span className="block p-3"><b className="block text-ink">{t.zh}</b><span className="mt-1 block text-[13px] leading-relaxed text-slate-500">{t.cap}</span></span>
          </>;
          return <li key={t.id}>{t.species ? <Link to={`/learn/s/${t.species}?portrait=${t.id}`} className="portrait-card card block h-full overflow-hidden hover:border-[var(--ui-strong)]">{body}</Link> : <div className="portrait-card card h-full overflow-hidden">{body}</div>}</li>;
        })}
      </ul>
    </div>
  );
}
