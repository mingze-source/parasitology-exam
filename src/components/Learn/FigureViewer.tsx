import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Maximize2, Scan, Tag, Flag, EyeOff, Eye, Pencil, Save, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getImage } from '../../learn/api';
import type { FigureSource, Hotspot } from '../../learn/types';
import { SourceLabel } from './SourceLabel';
import { Sci } from './RichText';
import { ReportDialog } from './ReportDialog';
import { loadAnnotations, saveAnnotations } from '../../learn/userData';
import { useLearn } from '../../learn/context';

export interface ViewerItem {
  file: string; title: string; caption?: string; source?: FigureSource | null; hotspots?: Hotspot[];
}

/**
 * Deep-zoom viewer (OpenSeadragon): wheel / pinch zoom, drag, 1:1 original size,
 * feature hotspots, prev / next, report, hide-from-my-atlas, and an admin hotspot editor.
 */
export function FigureViewer({ items, start, onClose, hidden, onToggleHidden }: {
  items: ViewerItem[]; start: number; onClose: () => void;
  hidden?: Set<string>; onToggleHidden?: (file: string) => void;
}) {
  const { isAdmin } = useLearn();
  const [i, setI] = useState(start);
  const item = items[i];
  const host = useRef<HTMLDivElement | null>(null);
  const viewer = useRef<any>(null);
  const OSDRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [showSpots, setShowSpots] = useState(true);
  const [spots, setSpots] = useState<Hotspot[]>(item.hotspots || []);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [openSpot, setOpenSpot] = useState<number | null>(null);
  const editingRef = useRef(false);
  editingRef.current = editing;

  // hotspots: admin-edited ones in Firestore win over the built-in ones
  useEffect(() => {
    let alive = true;
    setSpots(item.hotspots || []);
    setOpenSpot(null);
    loadAnnotations(item.file).then(a => { if (alive && a) setSpots(a); });
    return () => { alive = false; };
  }, [item.file]);

  // create the viewer once
  useEffect(() => {
    let alive = true;
    import('openseadragon').then(mod => {
      if (!alive || !host.current) return;
      const OSD: any = (mod as any).default || mod;
      OSDRef.current = OSD;
      viewer.current = OSD({
        element: host.current,
        showNavigationControl: false,
        maxZoomPixelRatio: 4,
        visibilityRatio: 0.6,
        constrainDuringPan: true,
        animationTime: 0.35,
        gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
        gestureSettingsTouch: { pinchToZoom: true, flickEnabled: true },
      });
      viewer.current.addHandler('canvas-click', (e: any) => {
        if (!editingRef.current || !e.quick) return;
        const vp = viewer.current.viewport.pointFromPixel(e.position);
        const item0 = viewer.current.world.getItemAt(0);
        if (!item0) return;
        const img = item0.viewportToImageCoordinates(vp);
        const size = item0.getContentSize();
        const x = img.x / size.x, y = img.y / size.y;
        if (x < 0 || y < 0 || x > 1 || y > 1) return;
        setDraft({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) });
        setDraftLabel(''); setDraftNote('');
      });
      setReady(true);
    });
    return () => { alive = false; viewer.current?.destroy(); viewer.current = null; };
  }, []);

  // open the current image
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    getImage(item.file).then(url => {
      if (!alive || !viewer.current) return;
      viewer.current.open({ type: 'image', url });
    }).catch(() => toast.error('圖片載入失敗'));
    return () => { alive = false; };
  }, [ready, item.file]);

  // draw hotspots as overlays
  const drawSpots = useCallback(() => {
    const v = viewer.current, OSD = OSDRef.current;
    if (!v || !OSD) return;
    v.clearOverlays();
    const it = v.world.getItemAt(0);
    if (!it) return;
    const list = showSpots || editing ? spots : [];
    list.forEach((s, n) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'learn-hotspot';
      el.setAttribute('aria-label', `${s.label}${s.note ? '：' + s.note : ''}`);
      el.innerHTML = `<span class="learn-hotspot-dot">${n + 1}</span><span class="learn-hotspot-label">${s.label.replace(/</g, '&lt;')}</span>`;
      // OpenSeadragon swallows normal clicks on overlays; its own tracker receives them
      new OSD.MouseTracker({ element: el, clickHandler: () => setOpenSpot(o => (o === n ? null : n)) });
      el.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setOpenSpot(o => (o === n ? null : n)); } };
      v.addOverlay({ element: el, location: it.imageToViewportCoordinates(new OSD.Point(s.x * it.getContentSize().x, s.y * it.getContentSize().y)), placement: OSD.Placement.CENTER });
    });
    if (draft) {
      const el = document.createElement('span');
      el.className = 'learn-hotspot-draft';
      v.addOverlay({ element: el, location: it.imageToViewportCoordinates(new OSD.Point(draft.x * it.getContentSize().x, draft.y * it.getContentSize().y)), placement: OSD.Placement.CENTER });
    }
  }, [spots, showSpots, editing, draft]);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.addHandler('open', drawSpots);
    drawSpots();
    return () => v.removeHandler('open', drawSpots);
  }, [drawSpots, ready]);

  const go = (d: number) => { setEditing(false); setDraft(null); setI(x => (x + d + items.length) % items.length); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && items.length > 1) go(1);
      if (e.key === 'ArrowLeft' && items.length > 1) go(-1);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [items.length]);

  const actualSize = () => {
    const v = viewer.current; const it = v?.world.getItemAt(0);
    if (it) v.viewport.zoomTo(it.imageToViewportZoom(1));
  };
  const fit = () => viewer.current?.viewport.goHome();

  const addDraft = () => {
    if (!draft || !draftLabel.trim()) return;
    setSpots(s => [...s, { ...draft, label: draftLabel.trim().slice(0, 40), ...(draftNote.trim() ? { note: draftNote.trim().slice(0, 200) } : {}) }]);
    setDraft(null);
  };
  const saveSpots = async () => {
    setSaving(true);
    try { await saveAnnotations(item.file, spots); toast.success('標註已儲存，所有人都看得到'); setEditing(false); }
    catch (e) { console.error(e); toast.error('儲存失敗（需要管理員權限並發布最新的資料庫規則）'); }
    finally { setSaving(false); }
  };

  const isHidden = hidden?.has(item.file);

  return (
    <div role="dialog" aria-modal="true" aria-label={item.title} className="fixed inset-0 z-[110] bg-[rgba(10,12,12,0.92)] flex flex-col">
      <div className="flex items-center gap-2 px-3 sm:px-5 h-14 text-[#FFFFFF]/90 shrink-0">
        <p className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#ECEDEE]"><Sci text={item.title} /></p>
        {items.length > 1 && <span className="text-[13px] text-[#B4B9BE] tnum">{i + 1} / {items.length}</span>}
        <button onClick={onClose} className="viewer-btn" aria-label="關閉"><X size={20} /></button>
      </div>

      <div className="relative flex-1 min-h-0">
        <div ref={host} className="absolute inset-0" />
        {items.length > 1 && (
          <>
            <button onClick={() => go(-1)} className="viewer-btn absolute left-2 top-1/2 -translate-y-1/2" aria-label="上一張"><ChevronLeft size={24} /></button>
            <button onClick={() => go(1)} className="viewer-btn absolute right-2 top-1/2 -translate-y-1/2" aria-label="下一張"><ChevronRight size={24} /></button>
          </>
        )}
        {openSpot !== null && spots[openSpot] && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-3 max-w-md w-[calc(100%-24px)] rounded-xl bg-[#1C1E21] border border-[#33363B] p-3 text-[#ECEDEE] shadow-xl">
            <p className="font-bold">{openSpot + 1}. {spots[openSpot].label}</p>
            {spots[openSpot].note && <p className="mt-1 text-[14px] text-[#B4B9BE]">{spots[openSpot].note}</p>}
            {editing && <button onClick={() => { setSpots(s => s.filter((_, k) => k !== openSpot)); setOpenSpot(null); }} className="mt-2 text-[13px] text-[#F08A78] inline-flex items-center gap-1"><Trash2 size={14} />刪除這個標註</button>}
          </div>
        )}
        {editing && draft && (
          <div className="absolute left-1/2 -translate-x-1/2 top-3 w-[min(420px,calc(100%-24px))] rounded-xl bg-[#1C1E21] border border-[#33363B] p-3 text-[#ECEDEE] shadow-xl">
            <p className="text-[13px] text-[#B4B9BE]">新標註（位置 {Math.round(draft.x * 100)}%, {Math.round(draft.y * 100)}%）</p>
            <input autoFocus value={draftLabel} onChange={e => setDraftLabel(e.target.value)} placeholder="特徵名稱，例如：許氏點" className="mt-2 w-full h-10 rounded-lg bg-[#131416] border border-[#41454B] px-3 text-[14px]" />
            <input value={draftNote} onChange={e => setDraftNote(e.target.value)} placeholder="說明（選填）" className="mt-2 w-full h-10 rounded-lg bg-[#131416] border border-[#41454B] px-3 text-[14px]" onKeyDown={e => e.key === 'Enter' && addDraft()} />
            <div className="mt-2 flex justify-end gap-2">
              <button onClick={() => setDraft(null)} className="viewer-btn h-9 px-3 text-[13px]">取消</button>
              <button onClick={addDraft} disabled={!draftLabel.trim()} className="h-9 px-3 rounded-lg bg-[#2E8A68] text-[#FFFFFF] text-[13px] font-bold disabled:opacity-50">加入</button>
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 bg-[#17181B] border-t border-[#26292D] px-3 sm:px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={fit} className="viewer-btn h-9 px-3 text-[13px]"><Scan size={16} />符合視窗</button>
          <button onClick={actualSize} className="viewer-btn h-9 px-3 text-[13px]"><Maximize2 size={16} />原始尺寸</button>
          {(spots.length > 0 || editing) && (
            <button onClick={() => setShowSpots(s => !s)} aria-pressed={showSpots} className="viewer-btn h-9 px-3 text-[13px]"><Tag size={16} />{showSpots ? '隱藏特徵標註' : `顯示特徵標註（${spots.length}）`}</button>
          )}
          <button onClick={() => setReporting(true)} className="viewer-btn h-9 px-3 text-[13px]"><Flag size={16} />回報這張照片</button>
          {onToggleHidden && (
            <button onClick={() => onToggleHidden(item.file)} className="viewer-btn h-9 px-3 text-[13px]">{isHidden ? <Eye size={16} /> : <EyeOff size={16} />}{isHidden ? '在我的圖鑑顯示' : '在我的圖鑑隱藏'}</button>
          )}
          {isAdmin && !editing && <button onClick={() => { setEditing(true); setShowSpots(true); }} className="viewer-btn h-9 px-3 text-[13px]"><Pencil size={16} />編輯標註</button>}
          {isAdmin && editing && (
            <>
              <span className="text-[12px] text-[#E0B455]">點圖片加標註</span>
              <button onClick={() => { setEditing(false); setDraft(null); loadAnnotations(item.file).then(a => setSpots(a || item.hotspots || [])); }} className="viewer-btn h-9 px-3 text-[13px]">放棄</button>
              <button onClick={saveSpots} disabled={saving} className="h-9 px-3 rounded-lg bg-[#2E8A68] text-[#FFFFFF] text-[13px] font-bold inline-flex items-center gap-1.5">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}儲存標註</button>
            </>
          )}
        </div>
        {item.caption && <p className="mt-2 text-[13px] text-[#B4B9BE]"><Sci text={item.caption} /></p>}
        <div className="mt-1 [&_*]:!text-[#9CA2A8]"><SourceLabel source={item.source} compact /></div>
      </div>
      {reporting && (
        <ReportDialog onClose={() => setReporting(false)}
          target={{ targetType: 'figure', targetId: item.file, imageUrl: item.file, label: `${item.title}${item.caption ? '｜' + item.caption : ''}` }} />
      )}
    </div>
  );
}
