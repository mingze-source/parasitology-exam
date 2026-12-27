// The guided tour: a menu of short chapters, then a cursor that works the real pages while a panel at the bottom explains.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Check, LayoutGrid, Pause, Play, RotateCcw, X } from 'lucide-react';
import { drawn } from '../lab/art';
import { CHAPTERS } from './chapters';
import { touring } from './flag';
import { Hand, Missing, Pointer, Stopped, type Pace } from './hand';
import './tour.css';

const SEEN = 'tour-seen';
const readSeen = () => { try { return new Set<string>(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set<string>(); } };
/** How long a text stays at least, in ms: about six characters a second and a moment to look around */
const reading = (text: string) => 1400 + text.length * 165;
const SPEEDS = [1, 1.5, 0.75];

interface Run { chapter: number; step: number; hand: Hand; ended: Promise<void> }

export default function Tour({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [seen, setSeen] = useState(readSeen);
  const [at, setAt] = useState<{ chapter: number; step: number } | null>(null);   // null: the menu
  const [ended, setEnded] = useState(false);
  const [auto, setAuto] = useState(true), [paused, setPaused] = useState(false), [speed, setSpeed] = useState(1);
  const [cover, setCover] = useState(false), [stuck, setStuck] = useState(false);
  const still = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches).current;
  const touch = useRef(matchMedia('(pointer: coarse)').matches).current;
  const cursor = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null);
  const pace = useRef<Pace>({ paused: false, speed: 1 }).current, autoRef = useRef(true);
  pace.paused = paused; pace.speed = speed; autoRef.current = auto;
  const pointer = useRef<Pointer | null>(null), run = useRef<Run | null>(null), job = useRef(0);
  const idle = useRef(false);   // the step came to its end while playing was off
  const chapter = at && CHAPTERS[at.chapter], step = chapter && at && chapter.steps[at.step], playing = !!at;

  const halt = useCallback(async () => {
    const r = run.current;
    if (r) { r.hand.stopped = true; await r.ended; }
    pointer.current?.highlight(null);
  }, []);

  // The page behind belongs to the tour while it plays: no focus, no clicks, nothing counted
  useEffect(() => {
    if (!playing) return;
    const root = document.getElementById('root')!;
    root.inert = true; touring.on = true;
    pointer.current = new Pointer({ cursor: cursor.current!, ring: ring.current!, dock: dock.current! });
    dock.current?.focus({ preventScroll: true });
    return () => { root.inert = false; touring.on = false; pointer.current?.dispose(); pointer.current = null; };
  }, [playing]);
  useEffect(() => { if (!playing) menu.current?.focus({ preventScroll: true }); }, [playing]);
  useEffect(() => () => { job.current++; if (run.current) run.current.hand.stopped = true; }, []);

  const show = async (c: number, s: number) => {
    const mine = ++job.current, stale = () => mine !== job.current;
    const list = CHAPTERS[c].steps;
    idle.current = false;
    setEnded(false); setStuck(false); setPaused(false);
    const before = run.current, follows = before?.chapter === c && before.step === s - 1 && !before.hand.stopped;
    setAt({ chapter: c, step: s });
    await new Promise(r => setTimeout(r, 0));   // the pointer exists once the panel is on the page
    if (follows) { before.hand.quick = true; await before.ended; } else await halt();
    if (stale() || !pointer.current) return;
    const hand = new Hand(pointer.current, pace, to => navigate(to), still);
    let finish!: () => void;
    run.current = { chapter: c, step: s, hand, ended: new Promise<void>(r => { finish = r; }) };
    try {
      if (!follows) {
        // Go to the start of the chapter and run quickly through the steps before this one
        setCover(true); hand.quick = true; pointer.current.show(false);
        await hand.go(CHAPTERS[c].start);
        for (const past of list.slice(0, s)) await past.play(hand);
        hand.quick = false;
        await hand.wait(250);
        setCover(false);
      }
      pointer.current.highlight(null);
      const t0 = performance.now();
      await list[s].play(hand);
      finish();
      if (hand.quick) return;   // the next step is already waiting
      await hand.wait(Math.max(1500, (reading(list[s].body) - (performance.now() - t0) * pace.speed)));
      if (stale() || hand.quick) return;
      if (!autoRef.current) { idle.current = true; return; }
      after(c, s);
    } catch (e) {
      if (e instanceof Stopped || stale()) return;
      if (!(e instanceof Missing)) console.error('導覽示範失敗', e);
      setStuck(true); pointer.current?.highlight(null);
    } finally { finish(); if (!stale()) setCover(false); }
  };
  const after = (c: number, s: number) => {
    if (s < CHAPTERS[c].steps.length - 1) { show(c, s + 1); return; }
    const all = new Set(readSeen()).add(CHAPTERS[c].id);
    try { localStorage.setItem(SEEN, JSON.stringify([...all])); } catch { /* private window */ }
    setSeen(all); setEnded(true); pointer.current?.show(false); pointer.current?.highlight(null);
  };

  /** Leaves the pages as a student would find them */
  const leave = async (then: () => void, to?: string) => {
    job.current++;
    await halt(); run.current = null;
    const path = location.hash.slice(1) || '/';
    const go = to ?? (path.startsWith('/exam') ? '/exam' : null);   // never leave someone in the demo exam
    if (go !== null) {
      if (path.split('?')[0] === go.split('?')[0]) { navigate('/bookmarks'); await new Promise(r => setTimeout(r, 60)); }
      navigate(go);
    }
    then();
  };
  const toMenu = () => leave(() => { setAt(null); setEnded(false); setCover(false); });
  const next = () => at && !ended && after(at.chapter, at.step);
  const prev = () => at && show(at.chapter, ended ? at.step : Math.max(0, at.step - 1));
  const going = auto && !paused;
  const toggle = () => {
    if (ended || !at) return;
    if (going) { setPaused(true); return; }
    setPaused(false); setAuto(true); autoRef.current = true;
    // Its wait is over already: carry on with the next one
    if (idle.current) next();
  };
  const step1 = (move: () => void) => () => { if (paused) { setAuto(false); autoRef.current = false; } move(); };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); at ? leave(onClose) : onClose(); return; }
      if (!at) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); step1(next)(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step1(prev)(); }
      else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button')) { e.preventDefault(); toggle(); }
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  });

  if (!at || !chapter || !step) return createPortal(
    <div className="tour-menu" role="dialog" aria-modal="true" aria-labelledby="tour-h" onClick={onClose}>
      <div ref={menu} tabIndex={-1} className="tour-sheet" onClick={e => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="tour-x" aria-label="關閉導覽"><X size={20} aria-hidden="true" /></button>
        <h2 id="tour-h">跟著游標走一遍</h2>
        <p>游標會在真的頁面上點給你看，每段不到一分鐘。示範的作答不會存進你的紀錄。</p>
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button type="button" onClick={() => { setAuto(!still); autoRef.current = !still; show(i, 0); }}>
                <span className="tour-art"><img src={drawn(c.art)} alt="" draggable={false} /><i aria-hidden="true"><Play size={20} fill="currentColor" /></i></span>
                <b>{c.title}{seen.has(c.id) && <span className="tour-done"><Check size={13} strokeWidth={3} aria-hidden="true" />看過</span>}</b>
                <span>{c.about}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="tour-foot">
          <p>之後從上方選單的「導覽」可以再看。</p>
          <button type="button" className="btn btn-quiet" onClick={onClose}>先不看</button>
          <button type="button" className="btn btn-primary" onClick={() => { const i = CHAPTERS.findIndex(c => !seen.has(c.id)); setAuto(!still); autoRef.current = !still; show(Math.max(0, i), 0); }}>
            <Play size={17} fill="currentColor" aria-hidden="true" />{seen.size && seen.size < CHAPTERS.length ? '接著看' : '從頭開始'}
          </button>
        </div>
      </div>
    </div>, document.body);

  const more = CHAPTERS[at.chapter + 1];
  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <div className="tour-shield" onClick={toggle} aria-hidden="true" />
      <div ref={ring} className="tour-ring" aria-hidden="true" />
      <div className="tour-cover" data-on={cover || undefined} aria-hidden="true"><span>正在打開畫面…</span></div>
      <div ref={cursor} className="tour-cursor" data-touch={touch || undefined} aria-hidden="true">
        <i />
        {!touch && <svg viewBox="0 0 34 40" width="34" height="40"><path d="M4.2 3.4C4 11.8 4.6 21.5 5 30.2L12.3 24.3L17.6 36.2L23.1 33.7L17.9 22.2L27.6 21.3C19.800 15.1 11.6 9 4.2 3.4Z" /></svg>}
      </div>
      <div ref={dock} tabIndex={-1} className="tour-dock">
        <div className="tour-bar" aria-hidden="true">
          {chapter.steps.map((s, i) => <span key={s.title} data-state={ended || i < at.step ? 'done' : i === at.step ? 'now' : undefined} data-still={!going || undefined} />)}
        </div>
        <button type="button" className="tour-x" onClick={() => leave(onClose)} aria-label="結束導覽"><X size={19} aria-hidden="true" /></button>
        {ended ? (
          <>
            <div className="tour-text" aria-live="polite">
              <p className="tour-part">{chapter.title}</p>
              <h2 id="tour-t">這一段看完了</h2>
              <p>{more ? `下一段是「${more.title}」：${more.about}。` : '六段都在這裡了，先挑一章開始讀吧。'}</p>
            </div>
            <div className="tour-keys">
              <button type="button" className="btn btn-quiet" onClick={() => show(at.chapter, 0)} aria-label="重看這一段" title="重看這一段"><RotateCcw size={17} aria-hidden="true" /></button>
              <button type="button" className="btn btn-quiet" onClick={toMenu}><LayoutGrid size={16} aria-hidden="true" /><span>全部段落</span></button>
              <button type="button" className={`btn ${more ? 'btn-secondary' : 'btn-primary'}`} onClick={() => leave(onClose, chapter.own.to)}>{chapter.own.label}</button>
              {more && <button type="button" className="btn btn-primary" onClick={() => show(at.chapter + 1, 0)}><Play size={16} fill="currentColor" aria-hidden="true" />下一段</button>}
            </div>
          </>
        ) : (
          <>
            <div className="tour-text" aria-live="polite">
              <p className="tour-part">{chapter.title}<span className="tnum">{at.step + 1}／{chapter.steps.length}</span></p>
              <h2 id="tour-t">{step.title}</h2>
              <p>{stuck ? `${step.body}（這一頁沒有順利打開，可能是網路不穩。可以按下一步，或稍後再看。）` : step.body}</p>
            </div>
            <div className="tour-keys">
              <button type="button" className="btn btn-quiet" onClick={toMenu} aria-label="全部段落" title="全部段落"><LayoutGrid size={17} aria-hidden="true" /></button>
              <button type="button" className="btn btn-quiet tnum" onClick={() => setSpeed(v => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length])} aria-label={`播放速度 ${speed} 倍，按一下更換`} title="播放速度">{speed}×</button>
              <button type="button" className="btn btn-secondary" onClick={step1(prev)} disabled={!at.step} aria-label="上一步" title="上一步（←）"><ChevronLeft size={19} aria-hidden="true" /></button>
              <button type="button" className="btn btn-secondary" onClick={toggle} aria-label={going ? '暫停' : '播放'} title={going ? '暫停（空白鍵）' : '播放（空白鍵）'}>{going ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}</button>
              <button type="button" className="btn btn-primary" onClick={step1(next)} title="下一步（→）"><span>下一步</span><ChevronRight size={19} aria-hidden="true" /></button>
            </div>
          </>
        )}
      </div>
    </div>, document.body);
}
