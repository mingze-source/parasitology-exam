import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { getTopic, useAsync } from '../../learn/api';
import { Blocks, PhotoPrefsContext } from './Blocks';
import { Sci } from './RichText';
import { ErrorState, LoadingState } from './LearnLayout';
import { useLearn } from '../../learn/context';
import { secId, unitNumber, UNIT_EN } from '../../learn/outline';
import { ChapterFooter, ChapterHero, PrevNext, SectionPills, SectionTitle, usePageOutline } from './Chapter';

export default function TopicPage() {
  const { id = '' } = useParams();
  const { index } = useLearn();
  const { data, error, loading, reload } = useAsync(() => getTopic(id), [id]);
  const ready = data && data.id === id ? data : null;
  usePageOutline(ready ? ready.parts.map(p => ({ id: secId(p.title), label: p.title, short: p.title.replace(/（.*?）/g, '').replace(/[:：].*$/, '').slice(0, 14) })) : null);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || data.id !== id) return loading ? <LoadingState /> : <ErrorState error={error} onRetry={reload} />;
  const unit = index?.units.find(u => u.id === data.unit);
  const num = index && unit ? unitNumber(index, unit.id) : undefined;
  return (
    <PhotoPrefsContext.Provider value={{ hidden: new Set(), manage: false, hotspots: {} }}>
      <article key={data.id}>
        <ChapterHero eyebrow={`Chapter ${num ?? ''} · ${unit ? unit.title : '主題'}`} num={num} title={data.title} sub={unit ? UNIT_EN[unit.id] : undefined} />
        {unit && <p className="mt-3 text-[13px] text-slate-500"><Link to={`/learn/u/${unit.id}`} className="hover:text-ink underline underline-offset-2">回到第 {num} 章 {unit.title}</Link></p>}
        <SectionPills />
        {data.parts.map((p, i) => (
          <section key={i}>
            <SectionTitle id={secId(p.title)}><Sci text={p.title} /></SectionTitle>
            <Blocks blocks={p.blocks} />
          </section>
        ))}
        <PrevNext kind="topic" id={data.id} />
        <ChapterFooter />
      </article>
    </PhotoPrefsContext.Provider>
  );
}
