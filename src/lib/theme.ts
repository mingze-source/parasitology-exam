// Light / dark / follow-system theme. The choice is kept in localStorage
// (best effort) and applied as data-theme on <html>.
import { useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
const KEY = 'theme-pref';
const EVENT = 'theme-pref-change';

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch { /* storage blocked */ }
  return 'light';
}

function systemDark(): boolean {
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; }
}

export function resolvedTheme(pref: ThemePref = getThemePref()): 'light' | 'dark' {
  return pref === 'system' ? (systemDark() ? 'dark' : 'light') : pref;
}

export function applyTheme(pref: ThemePref = getThemePref()) {
  const t = resolvedTheme(pref);
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#192033' : '#F8FAF7');
}

export function setThemePref(pref: ThemePref) {
  try { localStorage.setItem(KEY, pref); } catch { /* storage blocked */ }
  applyTheme(pref);
  window.dispatchEvent(new Event(EVENT));
}

/** Call once at start-up: applies the theme and follows OS changes in "system" mode. */
export function initTheme() {
  applyTheme();
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getThemePref() === 'system') { applyTheme('system'); window.dispatchEvent(new Event(EVENT)); }
    });
  } catch { /* old browsers */ }
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(getThemePref);
  const [resolved, setResolved] = useState(() => resolvedTheme());
  useEffect(() => {
    const on = () => { setPref(getThemePref()); setResolved(resolvedTheme()); };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return { pref, resolved, setPref: setThemePref };
}
