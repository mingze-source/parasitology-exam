// Course outline for the docs-style learning zone: chapter numbers, reading
// order and stable section ids shared by the sidebar, search and pages.
import { createContext, useContext } from 'react';
import type { LearnIndex } from './types';

/** English subtitle for each unit (chapter hero / sidebar). */
export const UNIT_EN: Record<string, string> = {
  intro: 'Introduction & Laboratory Methods',
  hemo: 'Blood & Tissue Flagellates, Malaria',
  amoeba: 'Amoebae',
  flagellate: 'Lumen Flagellates & Ciliates',
  coccidia: 'Coccidia & Sporozoa',
  lungblood: 'Lung & Blood Flukes',
  liverint: 'Liver & Intestinal Flukes',
  cestode: 'Cestodes',
  intnema: 'Intestinal Nematodes',
  tissnema: 'Tissue & Blood Nematodes',
  arthropod: 'Medical Arthropods',
};

export const TERM_LABEL = { mid: { zh: '期中考範圍', en: 'MIDTERM' }, final: { zh: '期末考範圍', en: 'FINAL' } } as const;

export interface OutlinePage { kind: 'topic' | 'species'; id: string; title: string; sub: string; unit: string; star?: boolean }

/** 1-based chapter number of a unit. */
export function unitNumber(index: LearnIndex, unitId: string) {
  return index.units.findIndex(u => u.id === unitId) + 1;
}

/** Pages of one unit in reading order: topics first, then species. */
export function unitPages(index: LearnIndex, unitId: string): OutlinePage[] {
  const u = index.units.find(x => x.id === unitId);
  if (!u) return [];
  const topics = u.topics.map(id => index.topics.find(t => t.id === id)).filter(Boolean).map(t => ({
    kind: 'topic' as const, id: t!.id, title: t!.title, sub: '主題', unit: u.id,
  }));
  const species = u.species.map(id => index.species.find(s => s.id === id)).filter(Boolean).map(s => ({
    kind: 'species' as const, id: s!.id, title: s!.zh, sub: s!.latin, unit: u.id, star: s!.star,
  }));
  return [...topics, ...species];
}

/** Every page of the course in reading order (for 上一頁／下一頁). */
export function coursePages(index: LearnIndex): OutlinePage[] {
  return index.units.flatMap(u => unitPages(index, u.id));
}

export const pagePath = (p: { kind: 'topic' | 'species'; id: string }) => `/learn/${p.kind === 'topic' ? 't' : 's'}/${p.id}`;

/** Stable DOM id for a section title (the app uses HashRouter, so no #anchors). */
export function secId(title: string) {
  let h = 5381;
  for (const ch of title.replace(/\s+/g, '')) h = ((h << 5) + h + ch.codePointAt(0)!) >>> 0;
  return `sec-${h.toString(36)}`;
}

const OFFSET = 176;
let cancelFollow: (() => void) | null = null;

/** Scrolls to a section and keeps it in place while images above it finish loading. */
export function scrollToSection(id: string, smooth = true) {
  const el = document.getElementById(id);
  if (!el) return false;
  cancelFollow?.();
  const go = (behavior: ScrollBehavior) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - OFFSET, behavior });
  go(smooth ? 'smooth' : 'auto');
  // Images above the target load later and push it down; nudge back until
  // the page settles or the reader scrolls by themselves.
  let stopped = false;
  const t0 = Date.now();
  const stop = () => { stopped = true; clearInterval(timer); clearTimeout(end); ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(e => window.removeEventListener(e, stop)); };
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(e => window.addEventListener(e, stop, { passive: true }));
  const timer = setInterval(() => {
    if (stopped || (smooth && Date.now() - t0 < 700)) return;
    if (Math.abs(el.getBoundingClientRect().top - OFFSET) > 6) go('auto');
  }, 200);
  const end = setTimeout(stop, 3000);
  cancelFollow = stop;
  return true;
}

/** Sections of the page being read, shown under it in the sidebar. */
export interface PageOutline { path: string; sections: { id: string; label: string; short?: string }[] }
export const OutlineContext = createContext<{ outline: PageOutline | null; active: string | null }>({
  outline: null, active: null,
});
/** Only the setter, so a page is not redrawn each time the highlighted section changes. */
export const SetOutlineContext = createContext<(o: PageOutline | null) => void>(() => {});
export const useOutline = () => useContext(OutlineContext);
