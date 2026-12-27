import { Credit } from '../Gallery';
import React from 'react';
import { Link } from 'react-router-dom';
import type { FigureSource } from '../../learn/types';
import { useLearn } from '../../learn/context';

const ORDER = ['tw-cdc', 'cdc-dpdx', 'class-slides', 'notes-drawn'];

/** The image source, always visible next to the picture. */
export function SourceLabel({ source, className = '', compact = false }: { source: FigureSource | null | undefined; className?: string; compact?: boolean }) {
  const { index } = useLearn();
  if ((source as any)?.file) return <Credit file={(source as any).file}/>;
  if (!source) return <p className={`text-[12px] text-amber-500 ${className}`}>來源：未標示（請回報）</p>;
  const keys = ORDER.filter(k => source.keys.includes(k));
  const text = source.text || keys.map(k => index?.sources[k]?.label || k).join('、');
  return (
    <p className={`text-[12px] leading-relaxed text-slate-500 ${className}`}>
      <span className="font-bold text-slate-400">圖片來源：</span>
      {source.drawn && !/^(?:本|自編)筆記/.test(text) ? '本站筆記重繪；' : ''}
      {text.replace(/^(?:本|自編)筆記繪製/, '本站筆記重繪')}
      {!compact && keys.length > 0 && (
        <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
          {keys.map(k => (
            <Link key={k} to="/learn/sources" className="inline-flex h-5 items-center rounded-full border border-[var(--ui-line)] px-2 text-[11px] font-medium text-slate-500 hover:text-ink" title={index?.sources[k]?.full}>
              {index?.sources[k]?.label}{index?.sources[k]?.license ? `・${index.sources[k].license}` : ''}
            </Link>
          ))}
        </span>
      )}
    </p>
  );
}
