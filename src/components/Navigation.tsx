import React, { useEffect, useState } from 'react';
import { auth, db } from '../lib/firebase';
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { LogIn, LogOut, Menu, MousePointerClick, X, Sun, Moon, Monitor } from 'lucide-react';
import { OPEN_ACCESS } from '../lib/session';
import { useTheme, type ThemePref } from '../lib/theme';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Avatar from './Avatar';

const THEME_OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: '淺色', Icon: Sun },
  { value: 'dark', label: '深色', Icon: Moon },
  { value: 'system', label: '跟隨系統', Icon: Monitor },
];

/** Compact button: cycles light → dark → system. */
function ThemeButton() {
  const { pref, setPref } = useTheme();
  const i = THEME_OPTIONS.findIndex(o => o.value === pref);
  const cur = THEME_OPTIONS[i < 0 ? 0 : i];
  const next = THEME_OPTIONS[(i + 1) % THEME_OPTIONS.length];
  return (
    <button
      onClick={() => setPref(next.value)}
      className="btn btn-quiet w-10 px-0"
      aria-label={`外觀：${cur.label}（點一下切換為${next.label}）`}
      title={`外觀：${cur.label}`}
    >
      <cur.Icon size={18} aria-hidden="true" />
    </button>
  );
}

/** Segmented control for the mobile menu. */
function ThemeSegment() {
  const { pref, setPref } = useTheme();
  return (
    <div className="px-2 pt-3 mt-2 border-t border-[var(--ui-line-3)]">
      <p className="text-[13px] font-bold text-slate-500 mb-2">外觀</p>
      <div role="radiogroup" aria-label="外觀" className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--ui-surface-3)] border border-[var(--ui-line)]">
        {THEME_OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={pref === value}
            onClick={() => setPref(value)}
            className={`h-10 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-1.5 ${pref === value ? 'bg-surface text-ink shadow-sm border border-[var(--ui-line)]' : 'text-slate-500'}`}
          >
            <Icon size={15} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
    </div>
  );
}

const openTour = () => window.dispatchEvent(new Event('open-tour'));

export default function Navigation() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', u.uid));
          setIsAdmin(adminDoc.exists());
        } catch (e) {
          console.error('Admin check failed:', e);
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => { setIsMenuOpen(false); }, [location]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      sessionStorage.setItem('logging_in', 'true');
      await signInWithPopup(auth, provider);
    } catch (error) {
      sessionStorage.removeItem('logging_in');
      console.error(error);
    }
  };

  const handleLogout = () => {
    signOut(auth);
    setIsMenuOpen(false);
  };

  const links = [
    { to: '/', label: '首頁', end: true },
    { to: '/learn', label: '學習區' },
    { to: '/exam', label: '測驗' },
    { to: '/stats', label: '歷程' },
    { to: '/mistakes', label: '錯題本' },
    { to: '/bookmarks', label: '收藏' },
    ...(isAdmin ? [{ to: '/admin', label: '管理後台' }] : []),
  ];

  const desktopLink = ({ isActive }: { isActive: boolean }) =>
    `relative h-16 px-2 lg:px-3 inline-flex items-center whitespace-nowrap text-[15px] font-medium transition-colors ${
      isActive
        ? 'text-ink after:absolute after:left-2 after:right-2 lg:after:left-3 lg:after:right-3 after:bottom-0 after:h-[2px] after:bg-brand-primary after:rounded-full'
        : 'text-slate-500 hover:text-ink'
    }`;

  const mobileLink = ({ isActive }: { isActive: boolean }) =>
    `flex items-center h-12 px-4 rounded-xl text-base font-medium ${isActive ? 'bg-[var(--ui-label)] text-ink' : 'text-slate-400 hover:bg-[var(--ui-line-3)]'}`;

  return (
    <nav aria-label="主選單" className="site-nav sticky top-0 z-50 -mx-2 sm:-mx-4 md:-mx-6 mb-6 md:mb-8 bg-[var(--ui-surface-2)]">
      <div className="max-w-7xl mx-auto h-16 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-brand-primary">
          <img src="/logo.svg" alt="" width={38} height={38} className="site-logo" />
          <span className="font-display text-[23px] text-ink whitespace-nowrap md:hidden lg:inline">寄生蟲學跑考</span>
        </Link>

        {user || OPEN_ACCESS ? (
          <>
            {/* Desktop */}
            <div className="hidden md:flex items-center gap-1 flex-1 justify-center" data-tour="nav">
              {links.map(l => (
                <NavLink key={l.to} to={l.to} end={l.end} className={desktopLink}>{l.label}</NavLink>
              ))}
            </div>
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button data-leaves onClick={openTour} className="btn btn-quiet h-10 px-2 lg:px-3" aria-label="看動畫導覽" title="看動畫導覽"><MousePointerClick size={18} aria-hidden="true" /><span className="hidden lg:inline">導覽</span></button>
              <span data-tour="theme"><ThemeButton /></span>
              {user ? <>
              <span className="flex items-center gap-2 pr-1">
                <Avatar user={user} />
                <span className="hidden lg:inline text-sm font-medium text-ink max-w-[120px] truncate">{user.displayName}</span>
              </span>
              <button data-leaves onClick={handleLogout} className="btn btn-quiet w-10 px-0" aria-label="登出" title="登出">
                <LogOut size={18} aria-hidden="true" />
              </button>
              </> : (
                <button data-leaves onClick={handleLogin} className="btn btn-quiet h-10" title="已有帳號的同學可以登入，看自己之前的紀錄"><LogIn size={18} aria-hidden="true" />登入</button>
              )}
            </div>

            {/* Mobile toggle */}
            <button
              onClick={() => setIsMenuOpen(o => !o)}
              className="md:hidden btn btn-quiet w-11 h-11 px-0"
              data-tour="nav"
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
              aria-label={isMenuOpen ? '關閉選單' : '開啟選單'}
            >
              {isMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>
          </>
        ) : (
          <div className="flex items-center gap-1">
          <ThemeButton />
          <button onClick={handleLogin} className="btn btn-primary h-10">
            <LogIn size={18} aria-hidden="true" />登入
          </button>
          </div>
        )}
      </div>

      {(user || OPEN_ACCESS) && isMenuOpen && (
        <div id="mobile-menu" className="md:hidden border-t border-[var(--ui-line)] bg-surface px-3 pb-4 pt-3 shadow-[0_12px_24px_-16px_var(--ui-shadow)]">
          <div className="flex items-center gap-3 px-2 pb-3 mb-2 border-b border-[var(--ui-line-3)]">
            {user && <Avatar user={user} size={40} />}
            <span className="min-w-0">
              <span className="block font-bold text-ink truncate">{user ? user.displayName : '訪客'}</span>
              <span className="block text-[13px] text-slate-500 truncate">{user ? user.email : '紀錄只存在這台裝置'}</span>
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {links.map(l => (
              <NavLink key={l.to} to={l.to} end={l.end} className={mobileLink}>{l.label}</NavLink>
            ))}
          </div>
          <button data-leaves onClick={() => { setIsMenuOpen(false); openTour(); }} className="mt-1 w-full flex items-center gap-2 h-12 px-4 rounded-xl text-base font-medium text-slate-400 hover:bg-[var(--ui-line-3)]">
            <MousePointerClick size={18} aria-hidden="true" />動畫導覽
          </button>
          <ThemeSegment />
          {user ? (
          <button data-leaves onClick={handleLogout} className="mt-2 w-full flex items-center gap-2 h-12 px-4 rounded-xl text-base font-medium text-rose-500 hover:bg-[var(--ui-danger-tint)]">
            <LogOut size={18} aria-hidden="true" />登出
          </button>
          ) : (
          <button data-leaves onClick={handleLogin} className="mt-2 w-full flex items-center gap-2 h-12 px-4 rounded-xl text-base font-medium text-ink hover:bg-[var(--ui-line-3)]">
            <LogIn size={18} aria-hidden="true" />登入
          </button>
          )}
        </div>
      )}
    </nav>
  );
}
