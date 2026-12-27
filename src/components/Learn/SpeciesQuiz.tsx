import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, XCircle, RotateCw, Target, Eye, Trophy } from 'lucide-react';
import { getQuestions, getSpecies, useLearnImage } from '../../learn/api';
import { useLearn } from '../../learn/context';
import { markPassed, recordWritten } from '../../learn/userData';
import { shuffle } from '../../lib/shuffle';
import type { Block, FigureSource, Hotspot, SpeciesDoc, SpeciesSummary, WrittenQuestion } from '../../learn/types';
import { Sci } from './RichText';
import {Credit} from '../Gallery';
import { SourceLabel } from './SourceLabel';

interface Photo { file: string; species: string; caption: string; source?: FigureSource | null }

function photosOf(doc: SpeciesDoc): Photo[] {
  const out: Photo[] = [];
  const walk = (bs: Block[]) => bs.forEach(b => {
    if (b.type === 'figure' && b.tiles?.length) b.tiles.forEach(t => out.push({ file: t.file, species: doc.id, caption: b.caption || '', source: b.source }));
    if (b.type === 'callout') walk(b.blocks);
  });
  doc.parts.filter(p => p.tab === 'morph' && !p.shared).forEach(p => walk(p.blocks));
  return out;
}

type Item =
  | { kind: 'guess'; photo: Photo; options: { id: string; zh: string }[] }
  | { kind: 'spot'; photo: Photo; spots: Hotspot[]; target: number }
  | { kind: 'mcq'; q: WrittenQuestion };

/** Short checkpoint at the end of a species page: guess-the-photo (predict first), click the feature, 3 written questions. */
export function SpeciesQuiz({ doc }: { doc: SpeciesDoc }) {
  const { byId, index } = useLearn();
  const [items, setItems] = useState<Item[] | null>(null);
  const [i, setI] = useState(0);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const own = photosOf(doc);
      // A few species list no look-alikes; other species of the same chapter then serve as the wrong options
      const others = doc.similar.length ? doc.similar.slice(0, 3)
        : shuffle<SpeciesSummary>((index?.species || []).filter(s => s.id !== doc.id && s.unit === byId.get(doc.id)?.unit)).slice(0, 3).map(s => s.id);
      const sims = await Promise.all(others.map(id => getSpecies(id).catch(() => null)));
      const qs = await getQuestions().catch(() => [] as WrittenQuestion[]);
      const list: Item[] = [];
      // 1–2 predict-then-reveal photo questions; half of the time the photo is a look-alike
      const pool = shuffle([...own.map(p => ({ p, w: 2 })), ...sims.filter(Boolean).flatMap(s => photosOf(s!).slice(0, 6).map(p => ({ p, w: 1 })))]);
      const pickPhotos = [own.length ? shuffle(own)[0] : null, pool.find(x => x.w === 1)?.p || null].filter(Boolean) as Photo[];
      for (const photo of pickPhotos) {
        const opts = [{ id: doc.id, zh: doc.zh }, ...others.map(id => ({ id, zh: byId.get(id)?.zh || id }))];
        list.push({ kind: 'guess', photo, options: shuffle(opts) });
      }
      // click-the-feature questions from hotspots
      const spotFiles = shuffle(Object.keys(doc.hotspots || {}));
      for (const f of spotFiles.slice(0, 2)) {
        const spots = doc.hotspots[f];
        const photo = own.find(p => p.file === f) || { file: f, species: doc.id, caption: '' };
        list.push({ kind: 'spot', photo, spots, target: Math.floor(Math.random() * spots.length) });
      }
      // 3 written questions about this species (standalone ones, not "承上題")
      shuffle(qs.filter(q => q.species.includes(doc.id) && !q.context && q.options.length >= 2)).slice(0, 3).forEach(q => list.push({ kind: 'mcq', q }));
      if (alive) { setItems(list); setI(0); setAnswered(null); setScore(0); }
    })();
    return () => { alive = false; };
  }, [doc.id, round]);

  const done = !!items && items.length > 0 && i >= items.length;
  const total = items ? items.length : 0;
  // Hooks stay above the early returns below.
  useEffect(() => { if (done && score === total) markPassed(doc.id); }, [done, score, total, doc.id]);
  if (!items) return null;
  if (!items.length) return null;
  const item = items[i];
  const finish = (ok: boolean) => { setAnswered(ok); if (ok) setScore(s => s + 1); };
  const next = () => { setI(x => x + 1); setAnswered(null); };

  return (
    <section className="card p-5 md:p-6" aria-labelledby="quiz-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quiz-h" className="font-display text-xl font-bold text-ink flex items-center gap-2"><Target size={20} />隨堂測驗</h2>
        <span className="text-[13px] text-slate-500 tnum">{done ? `完成 ${items.length} 題` : `第 ${i + 1} / ${items.length} 題・答對 ${score}`}</span>
      </div>
      <p className="mt-1 text-[13px] text-slate-500">先自己判斷，再看答案。看圖題的照片可能是這一種，也可能是長得像的另一種。</p>
      <div className="mt-4" aria-live="polite">
        {done ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-lg font-bold text-ink flex items-center gap-2"><Trophy size={20} className="text-amber-500" />答對 {score} / {items.length}{score === items.length ? '，這隻蟲過關了！' : ''}</p>
            <button onClick={() => setRound(r => r + 1)} className="btn btn-secondary h-10"><RotateCw size={16} />換一組題目</button>
          </div>
        ) : item.kind === 'guess' ? (
          <GuessItem item={item} answered={answered} onAnswer={finish} />
        ) : item.kind === 'spot' ? (
          <SpotItem item={item} answered={answered} onAnswer={finish} />
        ) : (
          <McqItem q={item.q} answered={answered} onAnswer={finish} />
        )}
        {!done && answered !== null && <button onClick={next} className="mt-4 btn btn-primary h-10">{i + 1 < items.length ? '下一題' : '看結果'}</button>}
      </div>
    </section>
  );
}

function GuessItem({ item, answered, onAnswer }: { item: Extract<Item, { kind: 'guess' }>; answered: boolean | null; onAnswer: (ok: boolean) => void }) {
  const { url } = useLearnImage(item.photo.file);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => setPick(null), [item.photo.file]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-4">
      <div className="min-w-0">
        <div className="rounded-xl overflow-hidden border border-[var(--ui-line)] bg-[var(--ui-surface-3)] aspect-square">{url && <img src={url} alt="猜猜這是哪一種" className="w-full h-full object-contain" />}</div>
        {answered === null && <div className="mt-1.5"><Credit file={item.photo.file} exam/></div>}
      </div>
      <div>
        <p className="font-bold text-ink">預測挑戰：這張照片是哪一種？</p>
        <div className="mt-3 grid gap-2">
          {item.options.map(o => {
            const right = o.id === item.photo.species;
            const st = answered === null ? '' : right ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-tint)]' : pick === o.id ? 'border-rose-500 bg-[var(--ui-danger-tint)]' : 'opacity-60';
            return (
              <button key={o.id} disabled={answered !== null} onClick={() => { setPick(o.id); onAnswer(right); }} className={`h-11 rounded-xl border-[1.5px] border-[var(--ui-line)] px-4 text-left font-bold text-ink ${st}`}>{o.zh}</button>
            );
          })}
        </div>
        {answered !== null && (
          <div className="mt-3 text-[14px] text-slate-400">
            <p className={answered ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>{answered ? '答對了' : `這張是 ${item.options.find(o => o.id === item.photo.species)?.zh}`}</p>
            <p className="mt-1"><Sci text={item.photo.caption.replace(/（來源.*$|（(?:本|自編)筆記.*$/, '')} /></p>
            <SourceLabel source={item.photo.source} compact />
            {item.photo.species && <Link to={`/learn/s/${item.photo.species}?sec=sec-morph`} className="underline underline-offset-2 text-ink text-[13px]">看這一種的形態辨識</Link>}
          </div>
        )}
      </div>
    </div>
  );
}

function SpotItem({ item, answered, onAnswer }: { item: Extract<Item, { kind: 'spot' }>; answered: boolean | null; onAnswer: (ok: boolean) => void }) {
  const { url } = useLearnImage(item.photo.file);
  const [click, setClick] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => setClick(null), [item.photo.file, item.target]);
  const target = item.spots[item.target];
  const onClick = (e: React.MouseEvent) => {
    if (answered !== null || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    setClick({ x, y });
    onAnswer(Math.hypot(x - target.x, y - target.y) <= (target.r ?? 0.14));
  };
  return (
    <div>
      <p className="font-bold text-ink">在照片上點出：「{target.label}」</p>
      <div ref={ref} onClick={onClick} className="relative mt-3 max-w-sm rounded-xl overflow-hidden border border-[var(--ui-line)] cursor-crosshair select-none" role="img" aria-label="點選照片中的特徵">
        {url && <img src={url} alt="" className="w-full block" draggable={false} />}
        {click && <span className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-[3px] border-amber-400" style={{ left: `${click.x * 100}%`, top: `${click.y * 100}%` }} />}
        {answered !== null && item.spots.map((s, k) => (
          <span key={k} className="absolute" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}>
            <span className={`absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full border-2 border-[#FFFFFF] ${k === item.target ? 'bg-[#1F6F55]' : 'bg-[#5B3E8F]'}`} />
            <span className="absolute left-0 top-3.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[rgba(17,19,21,0.82)] text-[#FFFFFF] text-[11px] font-bold whitespace-nowrap">{s.label}</span>
          </span>
        ))}
      </div>
      <div className="mt-1.5"><Credit file={item.photo.file} exam={answered === null} /></div>
      {answered !== null && (
        <p className={`mt-2 text-[14px] font-bold ${answered ? 'text-emerald-500' : 'text-rose-500'}`}>{answered ? '點對了' : '差一點，綠點才是'}<span className="ml-2 font-normal text-slate-400">{target.note}</span></p>
      )}
      {answered === null && <p className="mt-2 text-[12px] text-slate-500 flex items-center gap-1"><Eye size={13} />照片可以先到「形態辨識」放大看，這裡直接點位置。</p>}
    </div>
  );
}

function McqItem({ q, answered, onAnswer }: { q: WrittenQuestion; answered: boolean | null; onAnswer: (ok: boolean) => void }) {
  const [pick, setPick] = useState<string[]>([]);
  const multi = q.answer.length > 1;
  useEffect(() => setPick([]), [q.id]);
  const submit = (ans: string[]) => {
    const ok = q.free || (ans.length === q.answer.length && ans.every(a => q.answer.includes(a)));
    onAnswer(ok);
    recordWritten(q.id, ok, q.species, q.unit).catch(() => {});
  };
  return (
    <div>
      <p className="text-[12px] text-slate-500">{q.kind === 'national' ? '國考題' : '預測題'}・{q.source || q.label}</p>
      <p className="mt-1 font-medium text-ink text-[16px] leading-relaxed"><Sci text={q.stem} />{multi && <span className="ml-1 text-[13px] text-amber-500">（複選）</span>}</p>
      <div className="mt-3 grid gap-2">
        {q.options.map(o => {
          const right = q.free || q.answer.includes(o.key);
          const picked = pick.includes(o.key);
          const st = answered === null ? (picked ? 'border-ink' : '') : right ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-tint)]' : picked ? 'border-rose-500 bg-[var(--ui-danger-tint)]' : 'opacity-60';
          return (
            <button key={o.key} disabled={answered !== null} onClick={() => multi ? setPick(p => p.includes(o.key) ? p.filter(x => x !== o.key) : [...p, o.key]) : (setPick([o.key]), submit([o.key]))}
              className={`rounded-xl border-[1.5px] border-[var(--ui-line)] px-4 py-2.5 text-left flex gap-3 ${st}`}>
              <b className="text-ink">{o.key}</b><span className="text-ink"><Sci text={o.text} />{answered !== null && o.explain && <span className="block text-[13px] text-slate-500 mt-0.5"><Sci text={o.explain} /></span>}</span>
              {answered !== null && right && <CheckCircle2 size={18} className="ml-auto text-emerald-500 shrink-0" />}
              {answered !== null && !right && picked && <XCircle size={18} className="ml-auto text-rose-500 shrink-0" />}
            </button>
          );
        })}
      </div>
      {multi && answered === null && <button onClick={() => submit(pick)} disabled={!pick.length} className="mt-3 btn btn-primary h-10">送出</button>}
      {answered !== null && (q.core || q.explain) && <p className="mt-3 text-[14px] text-slate-400"><b className="text-ink">{q.core ? '核心觀念：' : '詳解：'}</b><Sci text={q.core || q.explain} /></p>}
    </div>
  );
}

export type { Photo };
