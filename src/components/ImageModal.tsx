import { Credit } from './Gallery';
import { MarkedPhoto } from './MarkedPhoto';
import { useExplain } from '../lib/explain';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ZoomIn, ZoomOut, RotateCw } from 'lucide-react';

interface ImageModalProps {
  isOpen: boolean;
  imageUrl: string;
  onClose: () => void;
}

export const ImageModal: React.FC<ImageModalProps> = ({ isOpen, imageUrl, onClose }) => {
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [showMarks, setShowMarks] = useState(true);
  const marks = useExplain()(imageUrl)?.marks || [];
  const stageRef = useRef<HTMLDivElement | null>(null);
  // Active pointers (mouse / fingers) and the gesture they started
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startOffset: { x: number; y: number }; startX: number; startY: number; startDist: number; startScale: number; moved: boolean } | null>(null);
  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  scaleRef.current = zoomScale;
  offsetRef.current = offset;

  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 6;
  const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  const applyZoom = (z: number) => {
    const next = clampZoom(z);
    setZoomScale(next);
    if (next <= 1) setOffset({ x: 0, y: 0 }); // back to centre when not zoomed in
  };

  // Reset controls state on open/close or image change
  useEffect(() => {
    if (isOpen) {
      setZoomScale(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
      pointers.current.clear();
      gesture.current = null;
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, imageUrl]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Mouse wheel / trackpad zoom. Needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = stageRef.current;
    if (!isOpen || !el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(scaleRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isOpen]);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const beginGesture = () => {
    const first = [...pointers.current.values()][0];
    if (!first) { gesture.current = null; return; }
    gesture.current = {
      startOffset: offsetRef.current, startX: first.x, startY: first.y,
      startDist: distance(), startScale: scaleRef.current,
      moved: gesture.current?.moved ?? false,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = null;
    beginGesture();
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (pointers.current.size >= 2 && g.startDist > 0) {
      // Pinch with two fingers
      g.moved = true;
      applyZoom(g.startScale * (distance() / g.startDist));
      return;
    }
    const first = [...pointers.current.values()][0];
    const dx = first.x - g.startX;
    const dy = first.y - g.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
    if (g.moved) setOffset({ x: g.startOffset.x + dx, y: g.startOffset.y + dy });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) { beginGesture(); return; }
    const wasTap = gesture.current && !gesture.current.moved;
    gesture.current = null;
    setDragging(false);
    // A plain click / tap toggles between 1x and 2x
    if (wasTap && e.type === 'pointerup') applyZoom(scaleRef.current === 1 ? 2 : 1);
  };

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    applyZoom(zoomScale + 0.5);
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    applyZoom(zoomScale - 0.5);
  };

  const handleRotate = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRotation(prev => (prev + 90) % 360);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 select-none"
          onClick={onClose}
        >
          {/* Top Panel Controls */}
          <div 
            className="absolute top-4 left-4 right-4 flex items-center justify-between z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur border border-white/10 rounded-2xl p-1.5 shadow-2xl">
              <button
                onClick={handleZoomIn}
                disabled={zoomScale >= MAX_ZOOM}
                className="p-2 text-slate-300 hover:text-white hover:bg-white/5 rounded-xl disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                title="放大"
                aria-label="放大"
              >
                <ZoomIn size={18} />
              </button>
              <button
                onClick={handleZoomOut}
                disabled={zoomScale <= MIN_ZOOM}
                className="p-2 text-slate-300 hover:text-white hover:bg-white/5 rounded-xl disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                title="縮小"
                aria-label="縮小"
              >
                <ZoomOut size={18} />
              </button>
              <button
                onClick={handleRotate}
                className="p-2 text-slate-300 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                title="旋轉"
                aria-label="旋轉"
              >
                <RotateCw size={18} />
              </button>
              <div className="w-px h-5 bg-white/10 mx-1"></div>
              <button
                onClick={handleReset}
                className="px-2 sm:px-3 py-1.5 whitespace-nowrap text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-all"
              >
                還原
              </button>
              {marks.length > 0 && (
                <button
                  onClick={() => setShowMarks(v => !v)}
                  aria-pressed={showMarks}
                  className="px-2 sm:px-3 py-1.5 whitespace-nowrap text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                >
                  {showMarks ? '隱藏圈註' : '顯示圈註'}
                </button>
              )}
              <span className="hidden sm:inline text-xs tnum text-slate-500 font-bold px-2">
                {Math.round(zoomScale * 100)}%
              </span>
            </div>

            <button
              onClick={onClose}
              className="p-3 bg-slate-900/80 hover:bg-rose-600 border border-white/10 hover:border-rose-500/30 rounded-2xl text-slate-300 hover:text-on-accent transition-all shadow-2xl flex items-center justify-center"
              title="關閉 (Esc)"
              aria-label="關閉"
            >
              <X size={20} />
            </button>
          </div>

          {/* Interactive image: drag to move, wheel / pinch to zoom, click for 1x / 2x */}
          <div
            ref={stageRef}
            className={`relative w-full h-full flex items-center justify-center overflow-hidden max-h-[80vh] max-w-[95vw] touch-none ${dragging ? 'cursor-grabbing' : zoomScale > 1 ? 'cursor-grab' : 'cursor-zoom-in'}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div
              className="relative"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoomScale}) rotate(${rotation}deg)`,
                transition: dragging ? 'none' : 'transform 0.2s ease-out',
              }}
            >
            <MarkedPhoto
              eager
              marks={showMarks ? marks : []}
              upright={rotation}
              src={imageUrl}
              alt="放大的題目圖片"
              referrerPolicy="no-referrer"
              draggable={false}
              className="max-h-[75vh] max-w-[90vw] md:max-h-[80vh] md:max-w-[85vw] object-contain rounded-2xl shadow-2xl border border-white/10 bg-slate-900 select-none"
            />
            </div>
          </div>

          <div className="absolute bottom-2 left-3 right-3 max-h-[14vh] overflow-auto rounded-lg bg-surface px-3 py-2" onClick={e=>e.stopPropagation()}>{marks.length > 0 && showMarks && (
            <ul className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium text-ink">
              {marks.map(m => <li key={m.n} className="flex items-center"><span className="photo-mark-key">{m.n}</span>{m.label}</li>)}
            </ul>
          )}<Credit file={imageUrl}/></div>
          {/* Prompt Guide Line */}
          <div className="absolute top-3 hidden md:block text-center select-none pointer-events-none">
            <span className="text-xs md:text-xs font-medium text-slate-500 tracking-wider bg-slate-900/60 backdrop-blur border border-white/5 px-4 py-2 rounded-full shadow-lg">
              點一下切換 1x / 2x・滾輪或雙指縮放・拖曳移動
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
