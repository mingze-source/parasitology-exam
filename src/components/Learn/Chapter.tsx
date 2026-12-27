// Building blocks for chapter-style pages (hero banner, key concepts, section
// headings, prev/next), modelled on a docs/notes site layout.
import React, { useContext, useEffect, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, KeyRound, AlertTriangle, Stethoscope, FileText } from 'lucide-react';
import { useLearn } from '../../learn/context';
import Drawing from '../Drawing';
import { portraitSrc, portraitsOf } from '../../lib/portraits';
import { SetOutlineContext, coursePages, pagePath, scrollToSection, unitNumber, useOutline, type OutlinePage, type PageOutline } from '../../learn/outline';

export function ChapterHero({ eyebrow, title, sub, num, art, children }: {
  eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; num?: number | string; /** stands in for the chapter's drawing */ art?: React.ReactNode; children?: React.ReactNode;
}) {
  const { index } = useLearn();
  const still = typeof num === 'number' && index?.units[num - 1]?.id;
  return (
    <header className={`learn-hero relative overflow-hidden rounded-2xl px-6 pt-7 pb-7 md:px-8 md:pt-8 md:pb-8 ${art ? 'has-portrait' : still ? 'has-model' : ''}`}>
      {art || still && <Drawing unit={still} className="learn-hero-model" />}
      <div className={`relative ${art ? 'sm:pr-[250px]' : still ? 'sm:pr-[220px]' : ''}`}>
      <p className="text-[14px] font-medium text-slate-500">{eyebrow}</p>
      <h1 className="mt-1 font-display text-3xl md:text-[42px] font-bold text-ink leading-tight">{title}</h1>
      {sub && <p className="mt-1 text-[16px] font-medium text-slate-400">{sub}</p>}
      {children && <div className="mt-5">{children}</div>}
      </div>
    </header>
  );
}

type Tone = 'key' | 'caution' | 'clinical' | 'exam';
const TONES: Record<Tone, { label: string; icon: React.ReactNode }> = {
  key: { label: '重點 Key Concepts', icon: <KeyRound size={14} /> },
  caution: { label: '注意 Caution', icon: <AlertTriangle size={14} /> },
  clinical: { label: '臨床關聯 Clinical', icon: <Stethoscope size={14} /> },
  exam: { label: '國考常考整理 High-Yield', icon: <FileText size={14} /> },
};

export function NoteBox({ tone, label, children, className = "" }: { tone: Tone; label?: string; children: React.ReactNode; className?: string; key?: React.Key }) {
  const t = TONES[tone];
  return (
    <aside className={`learn-box learn-box-${tone} my-5 rounded-xl border px-5 py-4 ${className}`}>
      <p className="learn-box-label flex items-center gap-1.5 text-[12.5px] font-bold mb-2">{t.icon}{label || t.label}</p>
      <div className="text-[15px] leading-[1.85] text-ink">{children}</div>
    </aside>
  );
}

export function SectionTitle({ id, children, en, level = 2 }: { id: string; children: React.ReactNode; en?: string; level?: 2 | 3 }) {
  if (level === 3) {
    return <h3 id={id} className="scroll-mt-32 mt-8 mb-2 font-display text-lg font-bold text-[var(--learn-key)]">{children}</h3>;
  }
  return (
    <h2 id={id} className="learn-h2 scroll-mt-32 mt-12 mb-4 pb-2 border-b border-[var(--ui-line)] font-display text-2xl font-bold text-ink flex items-baseline gap-2 flex-wrap">
      <span>{children}</span>{en && <span className="font-sans text-[17px] font-semibold text-slate-500">{en}</span>}
    </h2>
  );
}

/** Registers the page's sections in the sidebar and honours ?sec= deep links. */
export function usePageOutline(sections: PageOutline['sections'] | null) {
  const setOutline = useContext(SetOutlineContext);
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const key = sections ? sections.map(s => s.id).join('|') : '';
  useEffect(() => {
    if (!sections) return;
    setOutline({ path: pathname, sections });
    return () => setOutline(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, key]);
  const sec = params.get('sec');
  useEffect(() => {
    if (!sections) return;
    if (sec) {
      // Wait a frame so images above have their boxes.
      const t = setTimeout(() => scrollToSection(sec, false), 60);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, key, sec]);
}

/** Row of section buttons that stays under the search bar while reading. */
export function SectionPills() {
  const { outline, active } = useOutline();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && row.current) {
      const r = row.current;
      r.scrollTo({ left: el.offsetLeft - r.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    }
  }, [active]);
  if (!outline || outline.sections.length < 2) return null;
  return (
    <nav aria-label="本頁小節" data-tour="section-pills" className="sticky top-[124px] z-30 -mx-2 px-2 mt-4 py-2 bg-[var(--ui-ground)]/95 backdrop-blur border-b border-[var(--ui-line)]">
      <div ref={row} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {outline.sections.map(s => {
          const on = active === s.id;
          return (
            <button key={s.id} onClick={() => scrollToSection(s.id)} aria-current={on ? 'true' : undefined} title={s.label}
              className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors ${on ? 'bg-[var(--learn-key)] border-[var(--learn-key)] text-[#FFFFFF]' : 'bg-surface border-[var(--ui-field)] text-slate-400 hover:text-ink'}`}>
              {s.short || s.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function NavCard({ page, dir }: { page: OutlinePage; dir: 'prev' | 'next' }) {
  const { index } = useLearn();
  const n = index ? unitNumber(index, page.unit) : 0;
  const portrait = page.kind === 'species' ? portraitsOf(page.id)[0] : undefined;
  return (
    <Link to={pagePath(page)} className={`card relative px-5 py-4 hover:border-[var(--ui-strong)] flex flex-col ${dir === 'next' ? 'items-end text-right' : ''} ${portrait ? dir === 'next' ? 'pr-[92px]' : 'pl-[92px]' : ''}`}>
      {portrait && <img src={portraitSrc(portrait.id)} alt="" loading="lazy" draggable={false} className={`nav-portrait ${dir === 'next' ? 'is-next' : ''}`} />}
      <span className="text-[12px] text-slate-500 inline-flex items-center gap-1">
        {dir === 'prev' ? <><ChevronLeft size={13} />上一頁</> : <>下一頁<ChevronRight size={13} /></>}・Ch{n}
      </span>
      <span className="mt-1 font-bold text-ink">{page.title}</span>
      {page.kind === 'species' && <span className="text-[13px] text-slate-500"><i className="sci">{page.sub}</i></span>}
    </Link>
  );
}

export function PrevNext({ kind, id }: { kind: 'topic' | 'species'; id: string }) {
  const { index } = useLearn();
  if (!index) return null;
  const pages = coursePages(index);
  const i = pages.findIndex(p => p.kind === kind && p.id === id);
  if (i < 0) return null;
  const prev = pages[i - 1], next = pages[i + 1];
  return (
    <nav aria-label="上一頁與下一頁" className="mt-14 grid grid-cols-1 sm:grid-cols-2 gap-3">
      {prev ? <NavCard page={prev} dir="prev" /> : <span />}
      {next ? <NavCard page={next} dir="next" /> : <span />}
    </nav>
  );
}

export function ChapterFooter() {
  return (
    <p className="mt-10 pt-6 border-t border-[var(--ui-line)] text-center text-[12px] leading-relaxed text-slate-500">
      文字內容為自編筆記，僅供學習使用。圖片來源標在每張圖下方，完整清單見
      <Link to="/learn/sources" className="underline underline-offset-2 text-ink ml-0.5">參考資料與圖片來源</Link>。
    </p>
  );
}

