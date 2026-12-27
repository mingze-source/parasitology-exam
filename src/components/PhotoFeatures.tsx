import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { PhotoExplain } from '../lib/explain';
import { LatinText } from './LatinText';

type Group = PhotoExplain['sheet']['groups'][number];

function GroupList({ group, explain }: { group: Group; explain: PhotoExplain }) {
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {group.items.map(f => {
        const seen = !!explain.seen?.[f.key];
        const n = explain.number[f.key];
        return (
          <li key={f.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
            {explain.seen && (
              <span className={`mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] ${seen ? 'border-brand-primary bg-brand-primary text-on-accent' : 'border-[var(--ui-field)]'}`}>
                {seen && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                <span className="sr-only">{seen ? '看得到' : '這張看不到'}</span>
              </span>
            )}
            <span className="min-w-0 flex-1 text-slate-400">
              {n && <span className="photo-mark-key">{n}</span>}
              <b className={seen || !explain.seen ? 'text-ink' : 'font-medium'}><LatinText text={f.label} /></b>
              ：<LatinText text={f.text} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The fixed feature list of a parasite, ticked for what this photo shows. */
export function PhotoFeatures({ explain, className = '' }: { explain: PhotoExplain | null; className?: string }) {
  if (!explain) return null;
  const { sheet, seen, note } = explain;
  const has = (g: Group) => !!seen && g.items.some(f => seen[f.key]);
  const here = sheet.groups.filter(has), rest = sheet.groups.filter(g => !has(g));
  const mix = <p className="mt-3 text-[13px] leading-relaxed text-slate-400"><b className="text-ink">容易混淆：</b><LatinText text={sheet.mix} /></p>;
  const more = (title: string, inside: React.ReactNode) => (
    <details className="group mt-3">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] font-bold text-brand-primary [&::-webkit-details-marker]:hidden">
        <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />{title}
      </summary>
      {inside}
    </details>
  );
  const groups = (list: Group[]) => list.map(g => (
    <div key={g.name} className="mt-3 first:mt-0">
      <p className="text-[13px] font-bold text-brand-primary">{g.name}</p>
      <GroupList group={g} explain={explain} />
    </div>
  ));

  if (!seen) return <div className={className}>{more('特徵清單（這張照片還沒勾選）', <div className="mt-2">{groups(sheet.groups)}{mix}</div>)}</div>;
  return (
    <section aria-label="照片解析" className={`rounded-xl border border-[var(--ui-line-2)] bg-surface p-3.5 ${className}`}>
      <p className="mb-3 text-[14px] leading-relaxed text-ink"><b>看這張：</b><LatinText text={note || ''} /></p>
      {groups(here)}
      {mix}
      {rest.length > 0 && more('其他時期的特徵', <div className="mt-2">{groups(rest)}</div>)}
    </section>
  );
}
