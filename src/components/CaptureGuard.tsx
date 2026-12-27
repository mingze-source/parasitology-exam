// Screenshot / copy deterrent for accounts the admin hasn't allowed to capture.
//
// A web page cannot stop the operating system's screenshot keys or a phone
// camera. What this does is make casual copying harder and make every leak
// traceable:
//   • faint watermark with the account e-mail tiled over the whole site
//   • no text selection, copy, cut, right-click menu, image drag or long-press save
//   • Ctrl/Cmd + C / S / P / U and PrintScreen blocked; printing shows a notice
//   • the page blurs while the window is not focused (snipping tools take focus)
//     and right after PrintScreen / macOS Cmd+Shift
//   • pages driven by automation (navigator.webdriver, i.e. scripted / AI
//     browsers) are hidden behind a notice
// Admins and accounts with users/{uid}.canCapture are left alone (except the
// automation check, which applies to everyone but admins).
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert } from 'lucide-react';
import { OPEN_ACCESS } from '../lib/session';

const PREVIEW = import.meta.env.DEV && import.meta.env.VITE_LEARN_PREVIEW === '1';

function isEditable(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

/** Switched off while the site is open without sign-in. */
export function CaptureGuard(props: { email: string; allowed: boolean; admin: boolean }) {
  return OPEN_ACCESS ? null : <Guard {...props} />;
}

function Guard({ email, allowed, admin }: { email: string; allowed: boolean; admin: boolean }) {
  const [hidden, setHidden] = useState(false);
  const automated = useMemo(() => !PREVIEW && !admin && typeof navigator !== 'undefined' && (navigator as any).webdriver === true, [admin]);

  useEffect(() => {
    if (allowed) return;
    const root = document.documentElement;
    root.classList.add('no-capture');
    let t: ReturnType<typeof setTimeout> | null = null;
    const flash = (ms = 1500) => { setHidden(true); if (t) clearTimeout(t); t = setTimeout(() => setHidden(!document.hasFocus()), ms); };

    const stop = (e: Event) => { if (!isEditable(e.target)) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        try { navigator.clipboard?.writeText(''); } catch { /* ignore */ }
        flash();
        return;
      }
      // macOS screenshot shortcuts start with Cmd+Shift; Windows snipping is Win+Shift+S
      if ((e.metaKey && e.shiftKey) || (e.key === 'Meta' && e.shiftKey) || (e.shiftKey && k === 's' && e.metaKey)) { flash(); return; }
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 's', 'p', 'u'].includes(k) && !isEditable(e.target)) { e.preventDefault(); }
    };
    const onBlur = () => setHidden(true);
    const onFocus = () => setHidden(false);
    const onVis = () => setHidden(document.visibilityState !== 'visible');

    document.addEventListener('copy', stop);
    document.addEventListener('cut', stop);
    document.addEventListener('contextmenu', stop);
    document.addEventListener('dragstart', stop);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      root.classList.remove('no-capture');
      document.removeEventListener('copy', stop);
      document.removeEventListener('cut', stop);
      document.removeEventListener('contextmenu', stop);
      document.removeEventListener('dragstart', stop);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
      if (t) clearTimeout(t);
    };
  }, [allowed]);

  // Tiled watermark: account e-mail + date, drawn once as an SVG background.
  const mark = useMemo(() => {
    const day = new Date().toISOString().slice(0, 10);
    const text = `${email} · ${day}`.replace(/[<&>"]/g, '');
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='0' y='120' transform='rotate(-24 180 100)' font-family='sans-serif' font-size='14' fill='rgba(120,120,120,0.16)'>${text}</text></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }, [email]);

  if (automated) {
    return (
      <div className="fixed inset-0 z-[200] bg-[var(--ui-ground)] grid place-items-center p-6" role="alert">
        <div className="card max-w-md p-6 text-center">
          <ShieldAlert size={30} className="mx-auto text-rose-500" />
          <p className="mt-3 font-bold text-ink">偵測到自動化瀏覽器</p>
          <p className="mt-1 text-[14px] text-slate-400">本站內容不開放給程式或 AI 代理自動讀取。請用一般瀏覽器開啟。</p>
        </div>
      </div>
    );
  }
  if (allowed) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[150] print:hidden" style={{ backgroundImage: mark }} />
      {hidden && (
        <div className="fixed inset-0 z-[190] backdrop-blur-xl bg-[rgba(0,0,0,0.35)] grid place-items-center" aria-live="polite">
          <p className="rounded-xl bg-surface px-5 py-3 text-[14px] font-bold text-ink shadow-xl">回到這個視窗就會繼續顯示</p>
        </div>
      )}
      {createPortal(<div className="no-capture-print-notice">本站內容不開放列印。如需紙本，請洽管理員。</div>, document.body)}
    </>
  );
}
