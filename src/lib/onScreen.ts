// Load things as the reader scrolls to them.
import { useEffect, useRef, useState } from 'react';

/** How far outside the screen a picture starts to load, so it is usually ready on arrival. */
const NEAR = '600px 0px';

let near: IntersectionObserver | null = null;
const watchers = new Map<Element, (on: boolean) => void>();
function watch(el: Element, fn: (on: boolean) => void) {
  near ??= new IntersectionObserver(entries => {
    for (const e of entries) watchers.get(e.target)?.(e.isIntersecting);
  }, { rootMargin: NEAR });
  watchers.set(el, fn);
  near.observe(el);
  return () => { watchers.delete(el); near!.unobserve(el); };
}

/** True while the element is on screen or close to it. `always` skips the check. */
export function useNear<T extends Element>(always = false) {
  const ref = useRef<T | null>(null);
  const [on, set] = useState(always);
  useEffect(() => {
    if (always) { set(true); return; }
    return ref.current ? watch(ref.current, set) : undefined;
  }, [always]);
  return [ref, on] as const;
}

/**
 * Shows a long list a part at a time: put `end` on an element after the list, and `count`
 * grows by `step` whenever that element comes near the screen. A new `key` starts over.
 */
export function useGrowing<T extends HTMLElement = HTMLDivElement>(total: number, step: number, key = '') {
  const end = useRef<T | null>(null);
  const [state, set] = useState({ key, count: step });
  const count = state.key === key ? state.count : step;
  const more = count < total;
  useEffect(() => {
    if (!more || !end.current) return;
    // A new observer after each step reports again when the end is still near
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) set({ key, count: count + step });
    }, { rootMargin: '900px 0px' });
    io.observe(end.current);
    return () => io.disconnect();
  }, [key, count, step, more]);
  return { count: Math.min(count, total), more, end };
}
