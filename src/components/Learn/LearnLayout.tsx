import { Images } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AlertCircle, Loader2, RotateCw, Star, Menu, X, Microscope, ArrowLeftRight, Layers, PenLine, BarChart3, MessageCircle, ImageOff, BookMarked, BookX, Bookmark, CheckCircle2, PanelLeftClose, PanelLeftOpen, ArrowUp, ScanSearch } from 'lucide-react';
import { useLearnProgress } from '../../learn/userData';
import { LearnProvider, useLearn } from '../../learn/context';
import { LearnError } from '../../learn/api';
import { OutlineContext, SetOutlineContext, TERM_LABEL, pagePath, scrollToSection, unitPages, useOutline, type PageOutline } from '../../learn/outline';
import { LearnSearch } from './LearnSearch';
import { PageErrorBoundary } from './PageErrorBoundary';

const TOOLS = [
  {to:'/learn/gallery',label:'跑考圖庫',icon:Images},
  { to: '/learn/identify', label: '影像辨識', icon: ScanSearch },
  { to: '/learn/library', label: '圖鑑', icon: Microscope },
  { to: '/learn/compare', label: '比較工具', icon: ArrowLeftRight },
  { to: '/learn/cards', label: '速記卡', icon: Layers },
  { to: '/learn/practice', label: '筆試題', icon: PenLine },
  { to: '/learn/progress', label: '學習進度', icon: BarChart3 },
  { to: '/mistakes', label: '我的錯題本', icon: BookX },
  { to: '/bookmarks', label: '我的收藏', icon: Bookmark },
  { to: '/learn/tutor', label: 'AI 助教', icon: MessageCircle },
  { to: '/learn/reports', label: '圖片待更正', icon: ImageOff },
  { to: '/learn/sources', label: '參考資料與圖片來源', icon: BookMarked },
];

export function LoadingState({ label = '正在翻開筆記…' }: { label?: string }) {
  return (
    <div className="min-h-[40vh] grid place-items-center text-slate-500" role="status">
      <span className="flex flex-col items-center gap-2"><Loader2 size={26} className="animate-spin text-brand-primary" />{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: any; onRetry?: () => void }) {
  const msg = error instanceof LearnError ? error.message : '學習區內容讀取失敗，請稍後再試。';
  return (
    <div role="alert" className="max-w-lg mx-auto card p-6 text-center my-10">
      <AlertCircle size={28} className="mx-auto text-rose-500" />
      <p className="mt-3 text-ink font-bold">{msg}</p>
      {error instanceof LearnError && error.code === 'server' && <p className="mt-1 text-[13px] text-slate-500">若剛部署新版本，請確認 Vercel 部署已完成。</p>}
      {onRetry && <button onClick={onRetry} className="btn btn-secondary h-10 mt-4"><RotateCw size={16} />重新載入</button>}
    </div>
  );
}

const linkCls = (active: boolean) =>
  `flex items-start gap-2.5 rounded-lg px-3 py-2 text-[14px] leading-snug ${active ? 'bg-[var(--ui-accent-tint)] text-[var(--learn-key)] font-bold' : 'text-slate-400 hover:text-ink hover:bg-[var(--ui-hover)]'}`;

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { index } = useLearn();
  const { outline, active } = useOutline();
  const { pathname } = useLocation();
  const progress = useLearnProgress();
  // Which unit is open: the one holding the current page.
  const openUnit = useMemo(() => {
    if (!index) return null;
    const m = pathname.match(/^\/learn\/(u|s|t)\/([^/?]+)/);
    if (!m) return null;
    if (m[1] === 'u') return m[2];
    return (m[1] === 's' ? index.species.find(s => s.id === m[2])?.unit : index.topics.find(t => t.id === m[2])?.unit) || null;
  }, [index, pathname]);

  if (!index) return null;
  return (
    <nav aria-label="學習區目錄" className="flex flex-col gap-1 pb-10 text-[14px]">
      <NavLink to="/learn" end onClick={onNavigate} className={({ isActive }) => linkCls(isActive)}><Star size={15} className="mt-0.5 shrink-0" />首頁 總覽</NavLink>

      {(['mid', 'final'] as const).map(term => (
        <div key={term} className="mt-4">
          <p className="px-3 mb-1 text-[11.5px] font-bold tracking-[0.08em] text-slate-500">{TERM_LABEL[term].zh} {TERM_LABEL[term].en}</p>
          {index.units.map((u, i) => u.term !== term ? null : (
            <div key={u.id}>
              <NavLink to={`/learn/u/${u.id}`} onClick={onNavigate} className={() => linkCls(openUnit === u.id && pathname === `/learn/u/${u.id}`) + (openUnit === u.id ? ' text-ink' : '')}>
                <span className="w-5 shrink-0 text-[13px] font-bold text-[var(--learn-key)] tnum">{i + 1}</span>
                <span className={openUnit === u.id ? 'font-bold' : ''}>{u.title}</span>
              </NavLink>
              {openUnit === u.id && (
                <ul className="ml-[22px] pl-3 my-1 border-l border-[var(--ui-line)] flex flex-col">
                  {unitPages(index, u.id).map(p => {
                    const path = pagePath(p);
                    const here = pathname === path;
                    return (
                      <li key={path}>
                        <Link to={path} onClick={onNavigate} aria-current={here ? 'page' : undefined}
                          className={`block rounded-md px-2 py-1.5 text-[13px] leading-snug ${here ? 'text-[var(--learn-key)] font-bold' : 'text-slate-500 hover:text-ink'}`}>
                          {p.title}{p.star && <span className="ml-0.5 text-[10px]">⭐</span>}
                          {p.kind === 'species' && progress?.passed?.[p.id] ? <CheckCircle2 size={12} className="inline ml-1 -mt-0.5 text-[var(--learn-key)]" aria-label="隨堂測驗已過關" /> : null}
                          {p.kind === 'species' && <span className="block text-[11.5px] font-normal text-slate-500"><i className="sci">{p.sub}</i></span>}
                        </Link>
                        {here && outline && outline.path === path && outline.sections.length > 1 && (
                          <ul className="ml-2 mb-1 flex flex-col">
                            {outline.sections.map(s => (
                              <li key={s.id}>
                                <button onClick={() => { scrollToSection(s.id); onNavigate?.(); }}
                                  className={`w-full text-left rounded px-2 py-1 text-[12.5px] leading-snug ${active === s.id ? 'text-[var(--learn-key)] font-bold bg-[var(--ui-accent-tint)]' : 'text-slate-500 hover:text-ink'}`}>
                                  {s.label}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      ))}

      <div className="mt-4" data-tour="learn-nav">
        <p className="px-3 mb-1 text-[11.5px] font-bold tracking-[0.08em] text-slate-500">學習工具 TOOLS</p>
        {TOOLS.map(t => (
          <NavLink key={t.to} to={t.to} onClick={onNavigate} className={({ isActive }) => linkCls(isActive)}>
            <t.icon size={15} className="mt-0.5 shrink-0" />{t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 900);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  if (!show) return null;
  return (
    <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="回到頂端"
      className="fixed right-4 bottom-5 md:right-6 md:bottom-6 z-40 h-11 w-11 rounded-full grid place-items-center bg-[var(--learn-key)] text-[#FFFFFF] shadow-lg hover:opacity-90">
      <ArrowUp size={20} />
    </button>
  );
}

/** Thin bar at the very top showing how far down the page you are. */
function ReadingProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={bar} aria-hidden className="fixed top-0 left-0 z-[60] h-[3px] w-full origin-left learn-progress" style={{ transform: 'scaleX(0)' }} />;
}

function useScrollSpy(outline: PageOutline | null) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!outline) { setActive(null); return; }
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        let cur: string | null = outline.sections[0]?.id || null;
        for (const s of outline.sections) {
          const el = document.getElementById(s.id);
          if (el && el.getBoundingClientRect().top < 196) cur = s.id;
        }
        setActive(cur);
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [outline]);
  return active;
}

function Inner() {
  const { error, loading, index, reload } = useLearn();
  const [outline, setOutline] = useState<PageOutline | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('learn-sidebar') === 'closed'; } catch { return false; } });
  const toggle = () => setCollapsed(c => { try { localStorage.setItem('learn-sidebar', c ? 'open' : 'closed'); } catch { /* ignore */ } return !c; });
  const active = useScrollSpy(outline);
  const spy = useMemo(() => ({ outline, active }), [outline, active]);
  const { pathname } = useLocation();
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [drawer]);

  return (
    <SetOutlineContext.Provider value={setOutline}><OutlineContext.Provider value={spy}>
      <ReadingProgress />
      <BackToTop />
      <div className={`-mt-2 md:-mt-4 grid grid-cols-1 gap-0 ${collapsed ? '' : 'lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-8'}`}>
        <aside data-tour="learn-sidebar" className={`hidden ${collapsed ? '' : 'lg:block'} sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto overflow-x-hidden overscroll-contain pt-4 pr-2 border-r border-[var(--ui-line)] learn-scroll`}>
          <Sidebar />
        </aside>
        <div className="min-w-0 pb-10">
          <div className="sticky top-16 z-40 -mx-2 px-2 py-2.5 mb-5 bg-[var(--ui-ground)]/95 backdrop-blur flex items-center gap-2">
            <button onClick={() => setDrawer(true)} data-tour="learn-drawer" className="lg:hidden btn btn-secondary h-10 px-3 shrink-0" aria-label="打開目錄"><Menu size={17} />目錄</button>
            <button onClick={toggle} className="hidden lg:inline-flex btn btn-quiet h-10 px-3 shrink-0 text-[13px]" aria-label={collapsed ? '展開目錄' : '收合目錄'} title={collapsed ? '展開目錄' : '收合目錄（版面變寬）'}>
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}{collapsed ? '展開目錄' : '收合'}
            </button>
            <div className="flex-1 max-w-xl ml-auto" data-tour="learn-search">{pathname==='/learn/gallery'?<Link to="/exam" className="block text-right text-sm font-bold text-brand-primary">前往跑考準備 →</Link>:<LearnSearch />}</div>
          </div>
          <div className="max-w-[980px] mx-auto">
            {error && !index ? <ErrorState error={error} onRetry={reload} /> : loading && !index ? <LoadingState /> : <PageErrorBoundary resetKey={pathname}><Outlet /></PageErrorBoundary>}
          </div>
        </div>
      </div>
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="學習區目錄">
          <button className="absolute inset-0 bg-[rgba(0,0,0,0.45)]" onClick={() => setDrawer(false)} aria-label="關閉目錄" />
          <div className="absolute left-0 top-0 bottom-0 w-[86%] max-w-[320px] bg-[var(--ui-ground)] border-r border-[var(--ui-line)] overflow-y-auto p-3">
            <div className="flex items-center justify-between mb-2">
              <p className="font-display font-bold text-ink px-2">學習區目錄</p>
              <button onClick={() => setDrawer(false)} className="btn btn-quiet h-9 w-9 p-0" aria-label="關閉"><X size={18} /></button>
            </div>
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
    </OutlineContext.Provider></SetOutlineContext.Provider>
  );
}

export default function LearnLayout() {
  return <LearnProvider><Inner /></LearnProvider>;
}
