import { Credit } from '../Gallery';
import { range } from '../../learn/range';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ruler, Table2, ArrowLeftRight, Shuffle, GitBranch } from 'lucide-react';
import { MalariaKey } from './MalariaKey';
import { getCompare, getSpecies, useAsync } from '../../learn/api';
import { useLearn } from '../../learn/context';
import type { EggSize } from '../../learn/types';
import { Sci } from './RichText';
import { SecureImage } from './SecureImage';
import { LoadingState } from './LearnLayout';

const TOOLS = [
  { id: 'ruler', label: '蟲卵大小尺', Icon: Ruler },
  { id: 'side', label: '並排比較', Icon: ArrowLeftRight },
  { id: 'query', label: '跨章查詢表', Icon: Table2 },
  { id: 'pairs', label: '易混淆對照', Icon: Shuffle },
  { id: 'key', label: '瘧原蟲鑑別流程', Icon: GitBranch },
];
const KIND_LABEL: Record<string, string> = { egg: '蟲卵', cyst: '囊體', oocyst: '卵囊', larva: '微絲蟲' };

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const tool = params.get('tool') || (params.get('a') ? 'side' : 'ruler');
  const set = (k: string, v: string | null) => { const p = new URLSearchParams(params); v === null ? p.delete(k) : p.set(k, v); setParams(p, { replace: true }); };
  return (
    <div>
      <h1 className="font-display text-3xl md:text-4xl font-bold text-ink">比較工具</h1>
      <p className="mt-1 text-[14px] text-slate-500">寄生蟲最難的是分辨長得像的東西。數字全部取自筆記的「重要數字統整」與比較表。</p>
      <div role="tablist" className="mt-5 flex flex-wrap gap-2">
        {TOOLS.map(t => <button key={t.id} role="tab" aria-selected={tool === t.id} className="chip" aria-pressed={tool === t.id} onClick={() => set('tool', t.id)}><t.Icon size={15} />{t.label}</button>)}
      </div>
      <div className="mt-6">
        {tool === 'ruler' && <EggRuler focus={params.get('focus')} />}
        {tool === 'side' && <SideBySide a={params.get('a')} b={params.get('b')} onChange={(k, v) => set(k, v)} />}
        {tool === 'query' && <QueryTable />}
        {tool === 'pairs' && <Pairs />}
        {tool === 'key' && <div className="max-w-2xl"><MalariaKey /></div>}
      </div>
    </div>
  );
}

function EggRuler({ focus }: { focus: string | null }) {
  const { data } = useAsync(getCompare, []);
  const [kinds, setKinds] = useState<string[]>(['egg']);
  const [picked, setPicked] = useState<string[]>([]);
  // Opened from a species page: show the kind that species is measured in (cysts, larvae…)
  useEffect(() => {
    const own = data?.eggs.filter(e => e.species === focus).map(e => e.kind) || [];
    if (own.length) setKinds(own.includes('egg') ? ['egg'] : [...new Set(own)]);
  }, [data, focus]);
  if (!data) return <LoadingState />;
  const rows = data.eggs.filter(e => kinds.includes(e.kind)).sort((a, b) => Number(picked.includes(b.name)) - Number(picked.includes(a.name)) || b.length[1] - a.length[1]);
  const max = Math.max(...rows.map(r => r.length[1]), 10);
  const scaleMax = max > 150 ? Math.ceil(max / 50) * 50 : Math.ceil(max / 10) * 10;
  const ticks = Array.from({ length: 6 }, (_, i) => Math.round((scaleMax / 5) * i));
  const pct = (v: number) => `${(v / scaleMax) * 100}%`;
  return (
    <section aria-label="蟲卵大小尺">
      <div className="flex flex-wrap gap-2">
        {Object.entries(KIND_LABEL).map(([k, l]) => (
          <button key={k} className="chip" aria-pressed={kinds.includes(k)} onClick={() => setKinds(ks => ks.includes(k) ? ks.filter(x => x !== k) : [...ks, k])}>{l}</button>
        ))}
        {picked.length > 0 && <button onClick={() => setPicked([])} className="btn btn-quiet h-9 text-[13px]">清除勾選</button>}
      </div>
      <p className="mt-2 text-[13px] text-slate-500">橢圓是同一比例尺下的大小示意（取長、寬的中間值）；長條是長徑範圍。勾選的會移到最上面，方便一起比。</p>
      <div className="mt-4 card p-4 overflow-x-auto">
        <div className="min-w-[620px]">
          <div className="grid grid-cols-[170px_130px_minmax(0,1fr)] gap-3 text-[11px] text-slate-500 mb-1">
            <span /><span className="text-center">同比例大小</span>
            <div className="relative h-4 mr-6">{ticks.map(t => <span key={t} className="absolute -translate-x-1/2 tnum whitespace-nowrap" style={{ left: pct(t) }}>{t}{t === ticks[ticks.length - 1] ? ' µm' : ''}</span>)}</div>
          </div>
          <ul className="flex flex-col">
            {rows.map(e => {
              const hot = focus === e.species;
              const l = (e.length[0] + e.length[1]) / 2;
              const w = e.width ? (e.width[0] + e.width[1]) / 2 : e.kind === 'larva' ? 7 : l;
              const px = 120 / scaleMax; // pixels per µm in the size column
              return (
                <li key={e.name} className={`grid grid-cols-[170px_130px_minmax(0,1fr)] gap-3 items-center py-2 border-t border-[var(--ui-line-3)] ${hot || picked.includes(e.name) ? 'bg-[var(--ui-accent-tint)]' : ''}`}>
                  <label className="flex items-center gap-2 text-[13.5px] text-ink cursor-pointer">
                    <input type="checkbox" checked={picked.includes(e.name)} onChange={() => setPicked(p => p.includes(e.name) ? p.filter(x => x !== e.name) : [...p, e.name])} className="accent-[var(--ui-accent)]" />
                    <Link to={`/learn/s/${e.species}`} className="hover:underline">{e.name}</Link>
                  </label>
                  <div className="h-10 grid place-items-center" aria-hidden="true">
                    <span className={`block border-2 border-[var(--ui-accent)] bg-[var(--ui-accent-tint)] ${e.kind === 'larva' ? 'rounded-full' : 'rounded-[50%]'}`}
                      style={{ width: Math.max(4, l * px), height: Math.max(3, Math.min(40, w * px)) }} />
                  </div>
                  <div className="mr-6">
                    <div className="relative h-3">
                      {ticks.map(t => <span key={t} className="absolute top-0 bottom-0 w-px bg-[var(--ui-line-3)]" style={{ left: pct(t) }} />)}
                      <span className="absolute top-1/2 -translate-y-1/2 h-2.5 rounded-full bg-[var(--ui-accent)]" style={{ left: pct(e.length[0]), width: `max(4px, ${pct(e.length[1] - e.length[0])})` }} />
                    </div>
                    <p className="mt-1 text-[12px] text-slate-400 tnum">{range(e.length)}{e.width ? ` × ${range(e.width)}` : ''} µm{e.note ? `・${e.note}` : ''}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

function SideBySide({ a, b, onChange }: { a: string | null; b: string | null; onChange: (k: string, v: string) => void }) {
  const { index } = useLearn();
  const { data: compare } = useAsync(getCompare, []);
  const sa = useAsync(() => (a ? getSpecies(a) : Promise.resolve(null)), [a]);
  const sb = useAsync(() => (b ? getSpecies(b) : Promise.resolve(null)), [b]);
  if (!index) return null;
  const pairs = (compare?.pairs || []).filter(p => a && b && ((p.aSpecies.includes(a) && p.bSpecies.includes(b)) || (p.aSpecies.includes(b) && p.bSpecies.includes(a))));
  const pick = (k: 'a' | 'b', v: string | null) => (
    <select value={v || ''} onChange={e => onChange(k, e.target.value)} className="h-11 w-full rounded-xl border border-[var(--ui-field)] bg-surface px-3 text-[15px] text-ink" aria-label={k === 'a' ? '左邊的蟲' : '右邊的蟲'}>
      <option value="">選一種蟲…</option>
      {index.groups.map(g => <optgroup key={g} label={g}>{index.species.filter(s => s.group === g).map(s => <option key={s.id} value={s.id}>{s.zh}（{s.latin}）</option>)}</optgroup>)}
    </select>
  );
  const keys = [...new Set([...Object.keys(sa.data?.quick || {}), ...Object.keys(sb.data?.quick || {})])];
  const col = (d: any) => d && (
    <div className="flex flex-col gap-3">
      <Link to={`/learn/s/${d.id}`} className="font-display text-2xl font-bold text-ink hover:underline">{d.zh}</Link>
      <p className="-mt-2 text-slate-400"><i className="sci">{d.latin}</i></p>
      <div className="grid grid-cols-3 gap-1.5">
        {d.parts.filter((p: any) => p.tab === 'morph' && !p.shared).flatMap((p: any) => p.blocks.filter((x: any) => x.type === 'figure' && x.tiles?.length).map((x: any) => x.tiles[0])).slice(0, 6).map((t: any) => (
          <div key={t.file} className="min-w-0"><SecureImage file={t.file} alt={d.zh} fit="cover" className="aspect-square rounded-lg" /><Credit file={t.file} short/></div>
        ))}
      </div>
    </div>
  );
  return (
    <section aria-label="並排比較">
      <div className="grid grid-cols-2 gap-3">{pick('a', a)}{pick('b', b)}</div>
      {a && b && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4">{col(sa.data)}{col(sb.data)}</div>
          {keys.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--ui-line)]">
              <table className="w-full text-[14px] min-w-[560px]">
                <thead><tr className="bg-[#1F3A5F] text-[#FFFFFF]"><th className="text-left px-3 py-2 w-[18%]">項目</th><th className="text-left px-3 py-2">{sa.data?.zh}</th><th className="text-left px-3 py-2">{sb.data?.zh}</th></tr></thead>
                <tbody>{keys.map(k => (
                  <tr key={k} className="border-t border-[var(--ui-line-2)] align-top">
                    <th scope="row" className="text-left px-3 py-2 text-slate-500 font-bold">{k}</th>
                    <td className="px-3 py-2 text-ink"><Sci text={sa.data?.quick[k] || '—'} /></td>
                    <td className="px-3 py-2 text-ink"><Sci text={sb.data?.quick[k] || '—'} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {pairs.length > 0 && (
            <div className="mt-5 card p-4">
              <p className="font-bold text-ink mb-2">筆記怎麼分</p>
              <ul className="flex flex-col gap-2 text-[15px] text-slate-400">{pairs.map((p, i) => <li key={i}><b className="text-ink"><Sci text={p.a} /> vs <Sci text={p.b} /></b>：<Sci text={p.diff} /></li>)}</ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const DIMS: [string, string][] = [['route', '感染途徑'], ['specimen', '檢體'], ['host', '宿主／病媒／中間宿主'], ['drug', '藥物']];

function QueryTable() {
  const { index } = useLearn();
  const [dim, setDim] = useState('host');
  const [value, setValue] = useState<string | null>(null);
  const values = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of index?.species || []) for (const t of s.tags[dim] || []) m.set(t, (m.get(t) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [index, dim]);
  if (!index) return null;
  const hits = value ? index.species.filter(s => (s.tags[dim] || []).includes(value)) : [];
  return (
    <section aria-label="跨章查詢表">
      <p className="text-[14px] text-slate-500">例如：「吃淡水魚會感染哪些？」選宿主 → 淡水魚；「用 Praziquantel 的有哪些？」選藥物 → Praziquantel。</p>
      <div className="mt-3 flex flex-wrap gap-2">{DIMS.map(([k, l]) => <button key={k} className="chip" aria-pressed={dim === k} onClick={() => { setDim(k); setValue(null); }}>{l}</button>)}</div>
      <div className="mt-3 flex flex-wrap gap-1.5">{values.map(([v, n]) => <button key={v} className="chip" aria-pressed={value === v} onClick={() => setValue(v)}>{v}<span className="chip-count">{n}</span></button>)}</div>
      {value && (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--ui-line)]">
          <table className="w-full text-[14px] min-w-[600px]">
            <thead><tr className="bg-[#1F3A5F] text-[#FFFFFF]"><th className="text-left px-3 py-2">蟲</th><th className="text-left px-3 py-2">感染途徑</th><th className="text-left px-3 py-2">檢體</th><th className="text-left px-3 py-2">宿主／病媒</th><th className="text-left px-3 py-2">藥物</th></tr></thead>
            <tbody>{hits.map(s => (
              <tr key={s.id} className="border-t border-[var(--ui-line-2)]">
                <th scope="row" className="text-left px-3 py-2"><Link to={`/learn/s/${s.id}`} className="font-bold text-ink hover:underline">{s.zh}</Link><span className="block text-[12px] text-slate-500"><i className="sci">{s.latin}</i></span></th>
                {DIMS.map(([k]) => <td key={k} className="px-3 py-2 text-slate-400">{(s.tags[k] || []).join('、') || '—'}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12px] text-slate-600">標籤依筆記整理，只列出主要的途徑、檢體與宿主；細節以各物種頁為準。</p>
    </section>
  );
}

function Pairs() {
  const { data } = useAsync(getCompare, []);
  const [q, setQ] = useState('');
  if (!data) return <LoadingState />;
  const rows = data.pairs.filter(p => !q || (p.a + p.b + p.diff).includes(q));
  return (
    <section aria-label="易混淆對照">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋，例如：囊體、絲狀幼蟲、宿主" className="w-full sm:w-96 h-11 rounded-xl border border-[var(--ui-field)] bg-surface px-3 text-[15px] text-ink" />
      <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--ui-line)]">
        <table className="w-full text-[14px] min-w-[620px]">
          <thead><tr className="bg-[#1F3A5F] text-[#FFFFFF]"><th className="text-left px-3 py-2">概念 A</th><th className="text-left px-3 py-2">概念 B</th><th className="text-left px-3 py-2">差異</th></tr></thead>
          <tbody>{rows.map((p, i) => (
            <tr key={i} className="border-t border-[var(--ui-line-2)] align-top">
              <th scope="row" className="text-left px-3 py-2 font-bold text-ink">{p.aSpecies[0] ? <Link to={`/learn/s/${p.aSpecies[0]}`} className="hover:underline"><Sci text={p.a} /></Link> : <Sci text={p.a} />}</th>
              <td className="px-3 py-2 font-bold text-ink">{p.bSpecies[0] ? <Link to={`/learn/s/${p.bSpecies[0]}`} className="hover:underline"><Sci text={p.b} /></Link> : <Sci text={p.b} />}</td>
              <td className="px-3 py-2 text-slate-400"><Sci text={p.diff} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export type { EggSize };
