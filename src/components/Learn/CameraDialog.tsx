import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, X } from 'lucide-react';

/** Live camera view. Hands back a still frame; nothing is recorded. */
export function CameraDialog({ onPhoto, onClose }: { onPhoto: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState<{ min: number; max: number; value: number } | null>(null);
  const track = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    let alive = true;
    let stream: MediaStream | null = null;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError('這個瀏覽器不能直接開相機，請改用「上傳照片」。'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (!alive) { stream.getTracks().forEach(t => t.stop()); return; }
        track.current = stream.getVideoTracks()[0];
        const z = (track.current.getCapabilities?.() as any)?.zoom;
        if (z?.max > z?.min) setZoom({ min: z.min, max: z.max, value: (track.current.getSettings() as any).zoom || z.min });
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}); }
      } catch (e: any) {
        if (alive) setError(e?.name === 'NotAllowedError' ? '沒有相機權限。請在瀏覽器設定允許使用相機，或改用「上傳照片」。' : '找不到可用的相機，請改用「上傳照片」。');
      }
    })();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => { alive = false; stream?.getTracks().forEach(t => t.stop()); window.removeEventListener('keydown', esc); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shoot = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    onPhoto(c);
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="相機" className="fixed inset-0 z-[100] flex flex-col bg-[#0B0D0C] text-[#FFFFFF]">
      <div className="flex items-center justify-between p-3">
        <p className="text-[14px]">把蟲體或蟲卵放進圓圈，對焦清楚再拍</p>
        <button autoFocus onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-[#FFFFFF22]" aria-label="關閉相機"><X size={22} /></button>
      </div>
      <div className="relative flex-1 min-h-0">
        {error ? <p role="alert" className="absolute inset-0 grid place-items-center p-8 text-center">{error}</p> : <>
          <video ref={video} playsInline muted onLoadedData={() => setReady(true)} className="h-full w-full object-contain" />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(60%,60vh)] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-[#FFFFFFCC]" />
        </>}
      </div>
      <div className="flex flex-col items-center gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {zoom && !error && <label className="flex w-full max-w-sm items-center gap-3 text-[13px]">變焦
          <input type="range" min={zoom.min} max={zoom.max} step={0.1} value={zoom.value} className="flex-1"
            onChange={e => { const value = Number(e.target.value); setZoom({ ...zoom, value }); track.current?.applyConstraints({ advanced: [{ zoom: value } as any] }).catch(() => {}); }} /></label>}
        <button onClick={shoot} disabled={!ready || !!error} aria-label="拍照" className="grid h-16 w-16 place-items-center rounded-full bg-[#FFFFFF] text-[#0B0D0C] disabled:opacity-40"><Camera size={26} /></button>
      </div>
    </div>, document.body);
}
