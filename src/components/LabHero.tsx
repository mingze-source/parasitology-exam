// The lab bench at the top of the home and sign-in pages. Bringing the pointer to the eyepieces moves
// the view into them, where a random photo comes into focus. Everything else on the bench can be opened.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { createStage, type FusedView, type Slide, type Stage } from '../lab/stage';
import { drawn, LAB } from '../lab/art';
import { ITEMS, MARGIN, PLACES } from '../lab/items';

export interface HeroSlide extends Slide { caption: React.ReactNode; alt: string }
const OBJECTIVES = [{ z: 1, name: '低倍', ring: '#F0BC30' }, { z: 1.8, name: '中倍', ring: '#3F78C8' }, { z: 3, name: '高倍', ring: '#5FA15A' }];
const SEEN = 'lab-seen';
const readSeen = () => { try { return new Set<string>(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set<string>(); } };
const box = ([x, y, w, h]: readonly number[]) => ({ left: x, top: y, width: w, height: h });
/** The part of the drawing that a close-up shows; the same sum as in scripts/draw/make.sh */
const around = ([x, y, w, h]: readonly number[]) => { const l = Math.max(0, x - MARGIN), t = Math.max(0, y - MARGIN); return [l, t, Math.min(LAB.w, x + w + MARGIN) - l, Math.min(LAB.h, y + h + MARGIN) - t]; };

const parts = (root: HTMLElement): FusedView => {
  const field = root.querySelector<HTMLElement>('.scope-field')!, imgs = [...field.querySelectorAll('img')] as [HTMLImageElement, HTMLImageElement], paths = [...root.querySelectorAll<SVGPathElement>(':scope > svg > path')], seam = root.querySelector<SVGGElement>('g')!;
  return { root, field, imgs, right: imgs[1].parentElement!, shade: field.querySelector('path')!, rim: paths[0], inner: paths[1], outer: paths[2], seam, rings: [...seam.querySelectorAll('path')] as [SVGPathElement, SVGPathElement] };
};

/** linked: show the way to the notes (they need an account) */
export default function LabHero({ slides, linked, children }: { slides: HeroSlide[]; linked?: boolean; children: React.ReactNode }) {
  const host = useRef<HTMLElement>(null), frame = useRef<HTMLDivElement>(null), scene = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const view = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), note = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null);
  const latest = useRef(slides); latest.current = slides;
  const [current, setCurrent] = useState<HeroSlide | null>(null), [sharp, setSharp] = useState(false);
  const [zoom, setZoom] = useState(1), [focus, setFocus] = useState(0);
  const [open, setOpen] = useState<number | null>(null), [ready, setReady] = useState(''), [seen, setSeen] = useState(readSeen);
  const item = open === null ? null : ITEMS[open];

  useEffect(() => {
    let alive = true; const h = host.current!;
    const reset = () => { setFocus(0); if (!('looking' in h.dataset)) setZoom(1); };
    h.addEventListener('scope-reset', reset);
    stage.current = createStage({
      host: h, box: frame.current!, zone: h, scene: scene.current!, button: button.current!, view: parts(view.current!),
      slides: latest.current, onAway: () => setOpen(null),
      onSlide: i => alive && setCurrent(i === null ? null : latest.current[i] ?? null), onSharp: v => alive && setSharp(v),
    });
    return () => { alive = false; h.removeEventListener('scope-reset', reset); stage.current?.dispose(); stage.current = null; };
  }, []);
  useEffect(() => { stage.current?.setSlides(slides); }, [slides]);
  useEffect(() => {
    stage.current?.visit(item ? PLACES[item.id] : null);
    if (!item) { opener.current?.focus({ preventScroll: true }); opener.current = null; return; }
    note.current?.focus({ preventScroll: true });
    setSeen(old => { if (old.has(item.id)) return old; const n = new Set(old).add(item.id); try { localStorage.setItem(SEEN, JSON.stringify([...n])); } catch { /* private window */ } return n; });
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', keys); return () => window.removeEventListener('keydown', keys);
  }, [item]);
  const step = (d: number) => setOpen(i => ((i ?? 0) + d + ITEMS.length) % ITEMS.length);

  return (
    <section ref={host} className="lab-hero" data-sharp={sharp || undefined} aria-label="寄生蟲實驗室">
      <div ref={frame} className="lab-stage">
        <div ref={scene} className="lab-scene">
          <i />
          {item && <img key={item.id} className="lab-detail" data-ready={ready === item.id || undefined} src={drawn('d-' + item.id)} alt="" draggable={false} style={box(around(PLACES[item.id]))} onLoad={() => setReady(item.id)} />}
          {ITEMS.map((t, i) => (
            <button key={t.id} type="button" className="lab-item" data-id={t.id} data-seen={seen.has(t.id) || undefined} aria-label={t.zh} aria-expanded={open === i} style={box(PLACES[t.id])}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) stage.current?.reveal(PLACES[t.id]); }}
              onClick={e => { opener.current = e.currentTarget; setOpen(open === i ? null : i); }}><span aria-hidden="true">{t.zh}</span></button>
          ))}
        </div>
        <div ref={view} className="scope-view" aria-hidden="true">
          <div className="scope-field">
            <img alt="" draggable={false} />
            <div><img alt="" draggable={false} /></div>
            <svg><path className="scope-shade" /></svg>
          </div>
          <svg>
            <defs><pattern id="rubber" width="300" height="300" patternUnits="userSpaceOnUse"><image href={drawn('rubber')} width="300" height="300" /></pattern></defs>
            <g><path stroke="url(#rubber)" /><path stroke="url(#rubber)" /></g>
            <path style={{ fill: 'url(#rubber)', fillRule: 'evenodd' }} /><path className="scope-ink" /><path className="scope-ink" />
          </svg>
        </div>
        <button ref={button} type="button" className="lab-eye" aria-pressed="false" aria-label={current ? `${current.alt}。再按一次換下一張` : '看目鏡：隨機顯示一張照片'} />
        <button type="button" data-leave className="lab-leave btn btn-secondary"><X size={16} aria-hidden="true" />離開目鏡</button>
      </div>
      <p className="scope-hint" aria-hidden="true"><span className="hint-mouse">滑鼠移到目鏡看照片，桌上每樣東西都能點</span><span className="hint-touch">點目鏡看照片，左右拖動桌子</span></p>
      <div className="lab-copy" inert={!!item}>{children}</div>
      {item && (
        <div ref={note} className="lab-note" role="dialog" aria-label={item.zh} tabIndex={-1}>
          <button type="button" className="lab-note-x" onClick={() => setOpen(null)} aria-label="回到實驗桌"><X size={20} aria-hidden="true" /></button>
          <h2>{item.zh}</h2>
          <p className="lab-note-en" lang="en">{item.sci ? <i>{item.en}</i> : item.en}</p>
          <ul>{item.facts.map(f => <li key={f}>{f}</li>)}</ul>
          {linked && <a href={'#' + item.to} className="lab-note-link">{item.more}<ArrowRight size={16} aria-hidden="true" /></a>}
          <div className="lab-note-foot">
            <button type="button" className="btn btn-quiet" onClick={() => step(-1)}><ArrowLeft size={16} aria-hidden="true" />上一個</button>
            <span className="tnum">看過 {seen.size}／{ITEMS.length}</span>
            <button type="button" className="btn btn-quiet" onClick={() => step(1)}>下一個<ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </div>
      )}
      <div className="scope-panel" data-controls inert={!current}>
        <div className="lab-caption" aria-live="polite">{current?.caption}</div>
        <div className="scope-controls">
          <div role="group" aria-label="物鏡" className="scope-turret">
            {OBJECTIVES.map(b => <button key={b.z} type="button" aria-pressed={zoom === b.z} onClick={() => { setZoom(b.z); stage.current?.objective(b.z); }} style={{ '--ring': b.ring } as React.CSSProperties}>{b.name}</button>)}
          </div>
          <label className="scope-focus"><span>調焦</span><input type="range" min={-1} max={1} step={0.01} value={focus} onChange={e => { const v = +e.target.value; setFocus(v); stage.current?.focus(v); }} onDoubleClick={() => { setFocus(0); stage.current?.focus(0); }} /></label>
          <button type="button" className="btn btn-quiet scope-next" onClick={() => stage.current?.next()}>下一片<ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </section>
  );
}
