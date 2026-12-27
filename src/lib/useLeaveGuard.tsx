import React, { useEffect, useRef, useState } from 'react';

interface Text { title: string; body: string; leave: string; stay: string }

/**
 * Asks before the student walks away from work that is not saved. While `active`, it stops
 * links inside the site, anything marked `data-leaves` (log out, the tour) and the Back button,
 * plus closing or reloading the tab. Render `dialog`; call `ask` before other destructive buttons.
 */
export function useLeaveGuard(active: boolean, text: Text) {
  const [pending, setPending] = useState<{ go: () => void; stay?: () => void } | null>(null);
  const letGo = useRef(false);
  const stayButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;
    letGo.current = false;

    // Back needs an entry of its own to land on: the page stays the same and the dialog can open
    const hold = () => { if (!history.state?.guard) history.pushState({ ...history.state, guard: true }, ''); };
    history.scrollRestoration = 'manual';
    hold();

    const click = (e: MouseEvent) => {
      if (letGo.current || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as Element).closest?.<HTMLElement>('a[href^="#"], [data-leaves]');
      if (!el || (el as HTMLAnchorElement).target === '_blank') return;
      const href = el.getAttribute('href');
      if (href && href.split('?')[0] === location.hash.split('?')[0]) return;
      e.preventDefault(); e.stopPropagation();
      setPending({ go: () => { letGo.current = true; el.click(); } });
    };
    const back = () => {
      if (letGo.current || history.state?.guard) return;
      setPending({ go: () => { letGo.current = true; history.back(); }, stay: hold });
    };
    const unload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('click', click, true);
    window.addEventListener('popstate', back);
    window.addEventListener('beforeunload', unload);
    return () => {
      document.removeEventListener('click', click, true);
      window.removeEventListener('popstate', back);
      window.removeEventListener('beforeunload', unload);
      history.scrollRestoration = 'auto';
      setPending(null);
    };
  }, [active]);

  useEffect(() => { if (pending) stayButton.current?.focus(); }, [pending]);

  const stay = () => { pending?.stay?.(); setPending(null); };
  const dialog = pending && (
    <div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-body"
      className="fixed inset-0 z-[140] bg-[rgba(0,0,0,0.50)] grid place-items-center p-4"
      onClick={stay} onKeyDown={e => { if (e.key === 'Escape') stay(); }}>
      <div className="card w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
        <h2 id="leave-title" className="font-display text-xl font-bold text-ink">{text.title}</h2>
        <p id="leave-body" className="mt-2 text-[15px] leading-relaxed text-slate-400">{text.body}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => { const { go } = pending; setPending(null); go(); }} className="btn btn-danger-quiet h-11">{text.leave}</button>
          <button type="button" ref={stayButton} onClick={stay} className="btn btn-primary h-11">{text.stay}</button>
        </div>
      </div>
    </div>
  );
  return { dialog, ask: (go: () => void) => (active ? setPending({ go }) : go()) };
}
