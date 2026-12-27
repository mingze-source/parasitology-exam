import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, ArrowRight, ArrowDown, CornerLeftUp } from 'lucide-react';
import type { InteractiveLifeCycle, LifeNode, LifeScene } from '../../learn/types';
import { Sci } from './RichText';

const FLAG: Record<string, { label: string; cls: string }> = {
  infective: { label: '感染期', cls: 'bg-[#FDF3D2] text-[#7A5600] border-[#E2B93B]' },
  diagnostic: { label: '診斷期', cls: 'bg-[#E4ECF7] text-[#1F3A5F] border-[#1F3A5F]' },
  pathology: { label: '主要病變', cls: 'bg-[#FBE7E4] text-[#912018] border-[#B42318]' },
  relapse: { label: '復發', cls: 'bg-[#EEE7F8] text-[#4A3275] border-[#5B3E8F]' },
};

const TOUR = ['sporozoite', 'hepatocyte', 'liver-schizont', 'hypnozoite', 'merozoite', 'ring', 'trophozoite', 'schizont', 'rupture', 'gametocyte', 'exflagellation', 'ookinete', 'oocyst'];

/** Clickable life cycle (pilot: Plasmodium). Colours follow the notes: yellow = infective, navy = diagnostic, red = lesion. */
export function InteractiveCycle({ cycle, speciesId }: { cycle: InteractiveLifeCycle; speciesId: string }) {
  const nodes = useMemo(() => new Map(cycle.nodes.map(n => [n.id, n])), [cycle]);
  const applies = (n: LifeNode) => !n.only || n.only.includes(speciesId);
  const tour = TOUR.filter(id => nodes.has(id) && applies(nodes.get(id)!));
  const [sel, setSel] = useState<string>('sporozoite');
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setSel(s => { const i = tour.indexOf(s); return tour[(i + 1) % tour.length]; }), 2600);
    return () => clearInterval(t);
  }, [playing, tour.join()]);
  const node = nodes.get(sel)!;
  const nextOf = (id: string) => cycle.edges.filter(([a]) => a === id).map(([, b]) => b).filter(b => applies(nodes.get(b)!));

  const lane = (zone: string, order: string[]) => (
    <div className="rounded-xl border border-[var(--ui-line)] bg-[var(--ui-surface-2)] p-3">
      <p className="text-[12px] font-bold text-slate-500 mb-2">{cycle.zones.find(z => z.id === zone)?.label}</p>
      <ol className="flex flex-wrap items-center gap-1.5">
        {order.map((id, k) => {
          const n = nodes.get(id);
          if (!n) return null;
          const ok = applies(n);
          const active = sel === id;
          const f = n.flags[0] ? FLAG[n.flags[0]] : null;
          return (
            <li key={id} className="flex items-center gap-1.5">
              <button onClick={() => { setSel(id); setPlaying(false); }} aria-pressed={active}
                className={`h-9 px-3 rounded-lg border text-[13.5px] font-bold transition-colors ${active ? 'ring-2 ring-[var(--ui-accent)] ring-offset-1 ring-offset-[var(--ui-surface-2)]' : ''} ${f ? f.cls : 'bg-surface text-ink border-[var(--ui-field)]'} ${ok ? '' : '!bg-transparent !text-slate-500 !border-dashed !border-slate-500 opacity-70'}`}
                title={ok ? undefined : '這一種沒有這個時期'}>
                {n.label}{!ok && <span className="ml-1 text-[11.5px] font-medium">（本種無）</span>}
              </button>
              {k < order.length - 1 && <ArrowRight size={14} className="text-slate-600 shrink-0" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </div>
  );

  return (
    <section className="card p-4 md:p-5" aria-label={cycle.title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold text-ink">{cycle.title}</h3>
        <div className="flex gap-1.5">
          <button onClick={() => setPlaying(p => !p)} className="btn btn-secondary h-9 px-3 text-[13px]">{playing ? <Pause size={15} /> : <Play size={15} />}{playing ? '暫停' : '跟著走一遍'}</button>
          <button onClick={() => { setSel(tour[0]); setPlaying(false); }} className="btn btn-quiet h-9 px-3 text-[13px]"><RotateCcw size={15} />從頭</button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
        {Object.values(FLAG).map(f => <span key={f.label} className={`inline-flex h-6 items-center px-2 rounded-md border ${f.cls}`}>{f.label}</span>)}
        {cycle.nodes.some(n => !applies(n)) && <span className="inline-flex h-6 items-center px-2 rounded-md border border-dashed border-slate-500 text-slate-500">虛線＝這一種沒有這個時期</span>}
      </div>
      <div className="mt-4 grid gap-2">
        {lane('mosquito', ['exflagellation', 'ookinete', 'oocyst', 'sporozoite'])}
        <ArrowDown size={16} className="mx-auto text-slate-600" aria-hidden="true" />
        {lane('liver', ['hepatocyte', 'liver-schizont', 'hypnozoite'])}
        <ArrowDown size={16} className="mx-auto text-slate-600" aria-hidden="true" />
        {lane('blood', ['merozoite', 'ring', 'trophozoite', 'schizont', 'rupture', 'gametocyte'])}
      </div>
      <div className="mt-4 rounded-xl border border-[var(--ui-line)] bg-surface p-4" aria-live="polite">
        <p className="flex flex-wrap items-center gap-2 font-bold text-ink">
          {node.label}
          {node.flags.map(f => <span key={f} className={`inline-flex h-6 items-center px-2 rounded-md border text-[12px] ${FLAG[f]?.cls}`}>{FLAG[f]?.label}</span>)}
          {!applies(node) && <span className="text-[12px] font-normal text-slate-500">（這一種沒有這個時期）</span>}
        </p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-slate-400"><Sci text={node.text} /></p>
        {nextOf(sel).length > 0 && (
          <p className="mt-2 text-[13px] text-slate-500">下一步：{nextOf(sel).map(id => (
            <button key={id} onClick={() => setSel(id)} className="ml-1 underline underline-offset-2 text-ink">{nodes.get(id)!.label}</button>
          ))}</p>
        )}
      </div>
      <ul className="mt-3 list-disc pl-5 text-[13.5px] text-slate-500 flex flex-col gap-1">
        {cycle.notes.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
      <p className="mt-2 text-[12px] text-slate-600">內容依據：自編筆記、CDC DPDx 生活史。</p>
    </section>
  );
}

const WORDS = '感染期|感染|吞入|食入|吃入|鑽入|鑽皮|叮咬|診斷|糞便|尿液|痰|排出|產卵|成蟲|幼蟲';
const MARK = new RegExp(`(${WORDS})`);
const IS_MARK = new RegExp(`^(?:${WORDS})$`);

/** Arrow chains written in the notes ("A → B → C"), shown as numbered steps. */
export function StepChain({ steps }: { steps: string[]; key?: React.Key }) {
  return (
    <ol className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:items-stretch">
      {steps.map((s, i) => (
        <li key={i} className="flex sm:items-center gap-2">
          <span className="flex-1 sm:flex-none sm:max-w-[260px] rounded-lg border border-[var(--ui-line)] bg-surface px-3 py-2 text-[14px] leading-relaxed text-slate-400">
            <span className="mr-1.5 inline-grid place-items-center w-5 h-5 rounded-full bg-[var(--ui-label)] text-ink text-[11px] font-bold tnum">{i + 1}</span>
            {s.split(MARK).map((p, k) => (IS_MARK.test(p) ? <b key={k} className="text-ink">{p}</b> : <Sci key={k} text={p} />))}
          </span>
          {i < steps.length - 1 && <ArrowRight size={16} className="hidden sm:block text-slate-600 shrink-0" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

const ART = import.meta.glob('../../assets/life/*.webp', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
const art = (name: string) => ART[`../../assets/life/${name}.webp`];
const ZONE = { h: '人體', w: '水中', s: '外界環境', v: '病媒體內', a: '動物身上' };
const CARRIER: Record<string, string> = { mosquito: '蚊體內', tsetse: '采采蠅體內', kissingbug: '錐鼻蟲體內', sandfly: '白蛉體內', tick: '硬蜱', blackfly: '蚋體內', deerfly: '斑虻體內', midge: '蠓體內', beetle: '昆蟲體內', flea: '昆蟲體內' };
const MARKS = { i: { ...FLAG.infective, note: '這個時期會傳染' }, d: { ...FLAG.diagnostic, note: '檢體裡找得到' }, p: { ...FLAG.pathology, note: '造成傷害的地方' } };

/**
 * An illustrated life cycle. On a wide page the steps run clockwise: along the top, then back along the bottom.
 * Neighbouring steps in the same place share one block of colour. On a phone they run downwards.
 */
export function SceneCycle({ steps, scene, label }: { steps: string[]; scene: LifeScene; label?: string; key?: React.Key }) {
  const n = steps.length, two = n > 4 || (scene.loop && n === 4), cols = two ? Math.ceil(n / 2) : n;
  const at = (i: number) => (i < cols ? { row: 1, col: i + 1 } : { row: 2, col: 2 * cols - i });
  const groups: number[][] = [];
  scene.steps.forEach((s, i) => {
    const last = groups[groups.length - 1], prev = scene.steps[i - 1];
    if (last && prev.zone === s.zone && (s.zone !== 'v' || prev.pic === s.pic) && i !== cols) last.push(i); else groups.push([i]);
  });
  const marks = (['i', 'd', 'p'] as const).filter(m => scene.steps.some(s => s.mark === m));
  const gap = two && n % 2 === 1;                      // the free place under step 1
  return (
    <section className="life" aria-label={label || '生活史圖'}>
      {label && <h4 className="life-title"><Sci text={label} /></h4>}
      <div className="life-grid" style={{ '--cols': cols } as React.CSSProperties}>
        {groups.map(g => {
          const s0 = scene.steps[g[0]], a = at(g[0]), b = at(g[g.length - 1]), left = Math.min(a.col, b.col);
          return (
            <div key={g[0]} className={`life-zone life-${s0.zone}`} style={{ '--row': a.row, '--col': left, '--span': g.length } as React.CSSProperties}>
              <p className="life-place">{s0.zone === 'v' ? CARRIER[s0.pic] || ZONE.v : ZONE[s0.zone]}</p>
              <ol start={g[0] + 1} className="life-steps">
                {g.map(i => {
                  const s = scene.steps[i], p = at(i), m = s.mark && MARKS[s.mark];
                  const way = i === n - 1 ? (scene.loop && two && !gap ? 'up' : null) : i === cols - 1 ? 'down' : p.row === 1 ? 'right' : 'left';
                  return (
                    <li key={i} className="life-step" style={{ '--at': p.col - left + 1 } as React.CSSProperties}>
                      <div className="life-pic">
                        <img src={art(`life-${s.pic}`)} alt="" width={240} height={200} loading="lazy" decoding="async" />
                        {s.stage && <span className="life-stage"><img src={art(`stage-${s.stage}`)} alt="" width={160} height={160} loading="lazy" decoding="async" /></span>}
                        <b className="life-no tnum" aria-hidden="true">{i + 1}</b>
                        {m && <span className={`life-mark ${m.cls}`}>{m.label}</span>}
                      </div>
                      <p className="life-text"><Sci text={s.mark === 'i' ? steps[i].replace('（感染期）', '') : steps[i]} /></p>
                      {way && <i className={`life-arrow life-arrow-${way}`} aria-hidden="true"><ArrowRight size={16} strokeWidth={2.6} /></i>}
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
        {scene.loop && <p className={`life-back ${gap ? 'life-back-cell' : two ? 'life-back-phone' : 'life-back-row'}`}><CornerLeftUp size={gap ? 26 : 17} strokeWidth={2.4} aria-hidden="true" /><span>回到步驟 1</span></p>}
      </div>
      {marks.length > 0 && <ul className="life-key">{marks.map(m => <li key={m}><span className={`life-mark ${MARKS[m].cls}`}>{MARKS[m].label}</span>{MARKS[m].note}</li>)}</ul>}
    </section>
  );
}
