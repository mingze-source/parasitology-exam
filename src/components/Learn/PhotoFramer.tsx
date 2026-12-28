import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sharpSide } from '../../learn/identify';
import { ZoomIn, ZoomOut, RotateCw, Maximize, Lasso, Move } from 'lucide-react';

const OUT = 448;
const GUIDE = 0.66; // diameter of the dashed circle, as a fraction of the frame
interface View { zoom: number; x: number; y: number; turn: number }
const START: View = { zoom: 1, x: 0, y: 0, turn: 0 };

/**
 * Square viewfinder. The person circles one specimen, or drags and zooms until it fills the frame;
 * `cropRef` returns exactly what is inside, its side in photo pixels, and the same square in the photo's own resolution. x, y are fractions of the frame.
 */
export function PhotoFramer({ image, cropRef, onTouch }: { image: HTMLCanvasElement; onTouch?: () => void; cropRef: React.MutableRefObject<(() => { canvas: HTMLCanvasElement; side: number; sharp: HTMLCanvasElement }) | null> }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<View>(START);
  const [mode, setMode] = useState<'circle' | 'move'>('circle');
  const [path, setPath] = useState<{ x: number; y: number }[]>([]); // the line being drawn, in fractions of the frame
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // zoom 1 = the short side fills the frame; below 1 the whole photo fits with a margin
  const min = Math.min(image.width, image.height) / Math.max(image.width, image.height);
  const clamp = useCallback((v: View): View => {
    const zoom = Math.min(12, Math.max(min, v.zoom));
    const short = Math.min(image.width, image.height);
    const [w, h] = v.turn % 2 ? [image.height, image.width] : [image.width, image.height];
    const mx = Math.max(0, (w / short * zoom - 1) / 2), my = Math.max(0, (h / short * zoom - 1) / 2);
    return { zoom, turn: v.turn, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
  }, [image, min]);
  const touched = useRef(onTouch); touched.current = onTouch;
  const change = useCallback((f: (v: View) => View) => { touched.current?.(); setView(v => clamp(f(v))); }, [clamp]);
  const zoomBy = useCallback((k: number, px = 0, py = 0) => change(v => {
    const zoom = Math.min(12, Math.max(min, v.zoom * k)), r = zoom / v.zoom;
    return { ...v, zoom, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
  }), [change, min]);

  const paint = useCallback((c: HTMLCanvasElement, size: number) => {
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    // Fill the margin with the photo's own average colour, not black: black corners look like an eyepiece edge.
    const s = document.createElement('canvas'); s.width = s.height = 1;
    const sg = s.getContext('2d')!; sg.drawImage(image, 0, 0, 1, 1);
    const [r, gr, b] = sg.getImageData(0, 0, 1, 1).data;
    g.fillStyle = `rgb(${r},${gr},${b})`; g.fillRect(0, 0, size, size);
    g.imageSmoothingQuality = 'high';
    g.translate(size / 2 + view.x * size, size / 2 + view.y * size);
    g.rotate(view.turn * Math.PI / 2);
    const k = size * view.zoom / Math.min(image.width, image.height);
    g.drawImage(image, -image.width * k / 2, -image.height * k / 2, image.width * k, image.height * k);
  }, [image, view]);

  useEffect(() => { setView({ ...START, zoom: min }); setMode('circle'); }, [image, min]);
  useEffect(() => {
    if (canvas.current) paint(canvas.current, 720);
    cropRef.current = () => { const c = document.createElement('canvas'), sharp = document.createElement('canvas'), side = Math.min(image.width, image.height) / view.zoom; paint(c, OUT); paint(sharp, sharpSide(side)); return { canvas: c, side, sharp }; };
  }, [paint, cropRef, image, view.zoom]);

  // React attaches wheel listeners as passive, so the page would scroll while zooming
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), (e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5);
    };
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, [zoomBy]);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width - 0.5, y: (e.clientY - b.top) / b.height - 0.5 };
  };
  // Circled: zoom so that the drawn line lands on the dashed guide circle.
  const finish = () => {
    const xs = path.map(p => p.x), ys = path.map(p => p.y);
    setPath([]);
    if (path.length < 3) return;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), d = Math.max(x1 - x0, y1 - y0);
    if (d < 0.03) return;
    change(v => {
      const zoom = Math.min(12, Math.max(min, v.zoom * GUIDE / d)), r = zoom / v.zoom;
      return { ...v, zoom, x: (v.x - (x0 + x1) / 2) * r, y: (v.y - (y0 + y1) / 2) * r };
    });
    setMode('move');
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'circle' && pointers.current.size === 1 && pointers.current.has(e.pointerId)) { const p = at(e); setPath(l => [...l, p]); return; }
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const b = e.currentTarget.getBoundingClientRect();
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    const now = { x: e.clientX, y: e.clientY };
    if (other) {
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
      if (d0 > 8) zoomBy(d1 / d0, ((now.x + other.x) / 2 - b.left) / b.width - 0.5, ((now.y + other.y) / 2 - b.top) / b.height - 0.5);
    } else change(v => ({ ...v, x: v.x + (now.x - prev.x) / b.width, y: v.y + (now.y - prev.y) / b.height }));
    pointers.current.set(e.pointerId, now);
  };
  const release = (e: React.PointerEvent) => { if (pointers.current.delete(e.pointerId) && mode === 'circle' && pointers.current.size === 0) finish(); };
  const key = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] };
    if (step[e.key]) { e.preventDefault(); const [x, y] = step[e.key]; change(v => ({ ...v, x: v.x + x, y: v.y + y })); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.2); }
    else if (e.key === '-') { e.preventDefault(); zoomBy(1 / 1.2); }
  };

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--ui-surface-3)]">
        <canvas ref={canvas} tabIndex={0} role="img" aria-label="取景框。用方向鍵移動照片，用加號和減號縮放。"
          className={`h-full w-full touch-none ${mode === 'circle' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'} focus-visible:outline-2 focus-visible:outline-brand-primary`}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            setPath(mode === 'circle' && pointers.current.size === 1 ? [at(e)] : []); // a second finger means zoom, not draw
          }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release} onKeyDown={key} />
        {mode === 'circle' ? <svg aria-hidden="true" viewBox="-0.5 -0.5 1 1" className="pointer-events-none absolute inset-0 h-full w-full">
          <polyline points={path.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#FFFFFF" strokeWidth="0.016" strokeLinejoin="round" strokeLinecap="round" />
          <polyline points={path.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#0F7B4F" strokeWidth="0.009" strokeLinejoin="round" strokeLinecap="round" />
        </svg> : <div aria-hidden className="pointer-events-none absolute inset-[17%] rounded-full border-2 border-dashed border-[#FFFFFF] opacity-80 mix-blend-difference" />}
      </div>
      <div role="group" aria-label="取景方式" className="mt-2 flex gap-1.5">
        <button type="button" className="chip" aria-pressed={mode === 'circle'} onClick={() => setMode('circle')}><Lasso size={14} aria-hidden="true" />圈選</button>
        <button type="button" className="chip" aria-pressed={mode === 'move'} onClick={() => setMode('move')}><Move size={14} aria-hidden="true" />移動照片</button>
      </div>
      <div className="mt-2 flex items-center gap-1">
        <button type="button" className="btn btn-quiet w-10 px-0" onClick={() => zoomBy(1 / 1.25)} aria-label="縮小"><ZoomOut size={18} /></button>
        <input type="range" min={Math.log(min)} max={Math.log(12)} step={0.01} value={Math.log(view.zoom)} aria-label="縮放"
          onChange={e => zoomBy(Math.exp(Number(e.target.value)) / view.zoom)} className="flex-1 min-w-0 accent-[var(--ui-accent)]" />
        <button type="button" className="btn btn-quiet w-10 px-0" onClick={() => zoomBy(1.25)} aria-label="放大"><ZoomIn size={18} /></button>
        <button type="button" className="btn btn-quiet w-10 px-0" onClick={() => change(v => ({ ...v, turn: (v.turn + 1) % 4, x: 0, y: 0 }))} aria-label="旋轉 90 度"><RotateCw size={18} /></button>
        <button type="button" className="btn btn-quiet w-10 px-0" onClick={() => { touched.current?.(); setView({ ...START, zoom: min }); setMode('circle'); }} aria-label="看整張照片"><Maximize size={18} /></button>
      </div>
    </div>
  );
}
