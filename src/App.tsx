import {prepareCatalog} from './catalog';
import Gallery from './components/Gallery';
import React, { useEffect, useState } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// New page -> start at the top (HashRouter keeps the old scroll position otherwise)
function ScrollToTop() {
  const { pathname } = useLocation();
  React.useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

/** One page that fails shows a message instead of blanking the whole site. */
function PageGuard({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <PageErrorBoundary resetKey={pathname}>{children}</PageErrorBoundary>;
}
import { onAuthStateChanged, User, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, increment, onSnapshot } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { GUEST, OPEN_ACCESS, isGuest, setApproved } from './lib/session';
import { logLogin, type LoginStatus } from './lib/loginLog';
import { lazyPage } from './lib/lazyPage';
import { endOpening, holdOpening } from './lib/opening';
import { PageErrorBoundary } from './components/Learn/PageErrorBoundary';
import { isInAppBrowser, isLineBrowser } from './lib/inAppBrowser';
import toast, { Toaster } from 'react-hot-toast';
import { clearQuestionCache } from './lib/questionCache';
import { AlertCircle, ShieldAlert, Loader2 } from 'lucide-react';

import Navigation from './components/Navigation';
import Home from './components/Home';
import LabHero, { type HeroSlide } from './components/LabHero';
import { FIGURES, drawn } from './lab/art';
import { clearLearnCache } from './learn/api';
import { resetLearnUserData } from './learn/userData';
import { HomePopups } from './components/Learn/Onboarding';
import { CaptureGuard } from './components/CaptureGuard';

// Pages are loaded when opened, so the site itself starts quickly. The ones most
// people go to next are fetched ahead as soon as the first page is up (see below).
const loadExam = () => import('./components/Exam/ExamSession');
const loadMistakes = () => import('./components/MistakesReview');
const ExamSession = lazyPage(loadExam);
const MistakesReview = lazyPage(loadMistakes);
const Bookmarks = lazyPage(() => import('./components/Bookmarks'));
const Stats = lazyPage(() => import('./components/Stats'));
const AdminPanel = lazyPage(() => import('./components/Admin/AdminPanel'));
const loadLearn = () => import('./components/Learn/LearnLayout');
const LearnLayout = lazyPage(loadLearn);
// Opened straight on a learning page: get its frame while the account and the bank are loading
if (window.location.hash.startsWith('#/learn')) loadLearn().catch(() => {});
const LearnHome = lazyPage(() => import('./components/Learn/LearnHome'));
const Library = lazyPage(() => import('./components/Learn/Library'));
const SpeciesPage = lazyPage(() => import('./components/Learn/SpeciesPage'));
const TopicPage = lazyPage(() => import('./components/Learn/TopicPage'));
const UnitPage = lazyPage(() => import('./components/Learn/UnitPage'));
const Compare = lazyPage(() => import('./components/Learn/Compare'));
const Flashcards = lazyPage(() => import('./components/Learn/Flashcards'));
const WrittenPractice = lazyPage(() => import('./components/Learn/WrittenPractice'));
const LearnProgress = lazyPage(() => import('./components/Learn/LearnProgress'));
const Identify = lazyPage(() => import('./components/Learn/Identify'));
const Tutor = lazyPage(() => import('./components/Learn/Tutor'));
const Portraits = lazyPage(() => import('./components/Learn/Portraits'));
const PhotoReports = lazyPage(() => import('./components/Learn/PhotoReports'));
const Sources = lazyPage(() => import('./components/Learn/Sources'));

// Before signing in the microscope shows the drawings; exam photos need an account
const MODEL_SLIDES: HeroSlide[] = Object.entries(FIGURES).filter(([id]) => id !== 'intro').map(([id, n]) => ({
  id, alt: `手繪：${n.zh}`, load: () => Promise.resolve(drawn(id)!),
  caption: <><span className="block text-[17px] font-bold text-ink">{n.zh}</span><i className="text-[14px] text-slate-400">{n.la}</i></>,
}));

function LazyFallback() {
  useEffect(holdOpening, []);
  return (
    <div className="min-h-[40vh] grid place-items-center text-slate-500" role="status">
      <Loader2 size={26} className="animate-spin text-brand-primary" aria-hidden="true" />
    </div>
  );
}

// What the account was last time, so a returning student does not wait for the database.
// Only decides what the page shows first: the database and the API check the account themselves.
type Known = { status: 'pending' | 'active' | 'blocked'; admin: boolean };
const knownKey = (uid: string) => `account_${uid}`;
function lastKnown(uid: string): Known | null {
  try { return JSON.parse(localStorage.getItem(knownKey(uid)) || 'null'); } catch { return null; }
}
function remember(uid: string, known: Known | null) {
  try {
    if (known) localStorage.setItem(knownKey(uid), JSON.stringify(known)); else localStorage.removeItem(knownKey(uid));
  } catch { /* storage is off: the next visit just waits for the database */ }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [userStatus, setUserStatus] = useState<'pending' | 'active' | 'blocked'>('pending');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [canCapture, setCanCapture] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null); // the signed-in account, also while it browses as a guest

  // Everyone gets in while OPEN_ACCESS is on: accounts that are not approved, and visitors without one, use the site as a guest.
  const enter = (u: User | null, status: 'pending' | 'active' | 'blocked') => {
    const approved = !!u && status === 'active';
    setApproved(approved);
    setUser(!approved && OPEN_ACCESS ? GUEST : u);
    setUserStatus(OPEN_ACCESS ? 'active' : status);
  };

  useEffect(() => {
    // Local design preview only (npm run dev with VITE_LEARN_PREVIEW=1); never part of a production build.
    if ((import.meta.env.DEV && import.meta.env.VITE_LEARN_PREVIEW === '1')) {
      setUser({ uid: 'preview', email: 'preview@localhost', displayName: '預覽' } as any);
      setUserStatus('active');
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (!OPEN_ACCESS) setUser(u);
      setAccountId(u?.uid ?? null);
      setLoadError(false);
      const known = u && lastKnown(u.uid);
      const quick = known?.status === 'active';
      if (u && quick) {
        enter(u, 'active');
        setIsAdmin(known.admin);
        setLoading(false);
      }
      try {
      if (u) {
        // 1. Check Admin Status
        const adminDocRef = doc(db, 'admins', u.uid);
        const userDocRef = doc(db, 'users', u.uid);
        const [adminDoc, userDoc] = await Promise.all([getDoc(adminDocRef), getDoc(userDocRef)]);
        let isAdminUser = adminDoc.exists();
        const isLoggingIn = sessionStorage.getItem('logging_in') === 'true';
        let newOwner = false;
        if (!isAdminUser && !userDoc.exists() && isLoggingIn) {
          // A new account asks to be registered as administrator. The database (firestore.rules)
          // refuses everyone except the site owner, so the owner's address is not needed here.
          newOwner = isAdminUser = await setDoc(adminDocRef, { uid: u.uid, email: u.email, registeredAt: serverTimestamp() }).then(() => true, () => false);
        }
        setIsAdmin(isAdminUser);

        // 2. Check User Status
        
        if (userDoc.exists()) {
          sessionStorage.removeItem('logging_in'); // Clear just in case
          let status = userDoc.data()?.status || (userDoc.data()?.isBlocked ? 'blocked' : 'pending');
          
          // Administrators need no approval
          if (isAdminUser && status !== 'blocked') status = 'active';

          // Bookkeeping only, so the page does not wait for it
          setDoc(userDocRef, {
            email: u.email,
            displayName: u.displayName,
            photoURL: u.photoURL,
            updatedAt: serverTimestamp(),
            lastActiveAt: serverTimestamp(),
            loginCount: increment(1)
          }, { merge: true }).catch(e => console.error("User sync failed:", e));
          remember(u.uid, { status, admin: isAdminUser });
          enter(u, status as any);
          logLogin(u, status as LoginStatus);
        } else {
          // Document does not exist
          if (isLoggingIn) {
            const status = newOwner ? 'active' : 'pending';
            try {
              await setDoc(userDocRef, {
                email: u.email,
                displayName: u.displayName,
                photoURL: u.photoURL,
                uid: u.uid,
                status,
                loginCount: 1,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastActiveAt: serverTimestamp()
              });
              enter(u, status as any);
              logLogin(u, status as LoginStatus);
            } catch (e) {
              console.error("User registration failed:", e);
              if (OPEN_ACCESS) enter(u, 'pending');
            } finally {
              sessionStorage.removeItem('logging_in');
            }
          } else {
            // User was deleted by admin! Sign out of Firebase Auth to completely terminate session
            console.warn("User account was deleted. Signing out.");
            sessionStorage.removeItem('logging_in');
            remember(u.uid, null);
            await auth.signOut();
            enter(null, 'pending');
            setIsAdmin(false);
            setLoading(false);
            return;
          }
        }
      } else {
        enter(null, 'pending');
        setIsAdmin(false);
        clearQuestionCache(); // don't leave the question bank behind after signing out
        clearLearnCache();
        resetLearnUserData();
      }
      } catch (e) {
        // e.g. offline, or the daily Firestore quota is used up
        console.error('Loading account failed:', e);
        if (!quick) setLoadError(true);
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Follow the account status live, so an approved student gets in without
  // reloading and a blocked account is shut out straight away.
  useEffect(() => {
    const u = auth.currentUser;
    if (!user || !accountId || u?.uid !== accountId) return;
    return onSnapshot(doc(db, 'users', accountId), (snap) => {
      if (!snap.exists()) return; // first login: the document is still being created
      const data = snap.data();
      const own = data?.status || (data?.isBlocked ? 'blocked' : 'pending');
      const status = isAdmin && own !== 'blocked' ? 'active' : own;
      if (status !== 'active') remember(accountId, null);
      if (OPEN_ACCESS) enter(auth.currentUser, status);
      else setUserStatus(status);
      setCanCapture(data?.canCapture === true);
      // A guest keeps using the bank; when the account changes, the effect below clears it
      if (!OPEN_ACCESS && status !== 'active') { clearQuestionCache(); clearLearnCache(); }
    }, (err) => console.warn('Account status listener failed:', err));
  }, [user, accountId, isAdmin]);

  const signIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      sessionStorage.setItem('logging_in', 'true');
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      sessionStorage.removeItem('logging_in');
      console.error("Login failed:", error);
      const code = error?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      toast.error(
        code === 'auth/popup-blocked' ? '瀏覽器擋住了登入視窗，請允許彈出視窗後再試一次。'
        : code === 'auth/network-request-failed' ? '網路連線有問題，請確認網路後再試一次。'
        : code === 'auth/unauthorized-domain' ? '這個網址還沒加入登入白名單，請通知管理員。'
        : '登入失敗，請再試一次。若持續失敗，請改用 Chrome 或 Safari 開啟。',
        { duration: 6000 }
      );
    }
  };

  const [ready,setReady]=useState('')
  const [bankError,setBankError]=useState(false)
  const account=!loading&&userStatus==='active'&&!loadError ? user?.uid : undefined
  useEffect(()=>{
    let alive=true
    setReady('')
    setBankError(false)
    if(account)prepareCatalog(()=>alive).then(()=>{if(alive)setReady(account)}).catch(e=>{
      if(alive){console.error('題庫載入失敗',e);setBankError(true)}
    })
    return ()=>{alive=false;clearQuestionCache();clearLearnCache()}
  },[account])
  const up=!!account&&ready===account
  useEffect(()=>{
    if(!up)return
    // Fetched ahead once the first page has had time to draw, so opening them does not wait
    const t=setTimeout(()=>{for(const load of [loadExam,loadMistakes])load().catch(()=>{})},2500)
    return ()=>clearTimeout(t)
  },[up])
  const waiting=!(account&&bankError)&&(loading||(!!account&&ready!==account))
  useEffect(()=>{if(!waiting)endOpening()},[waiting])
  if(account&&bankError)return <main className="p-10 text-center text-ink"><p>題庫載入失敗，請確認連線與帳號權限。</p><button className="btn btn-primary mt-4" onClick={()=>window.location.reload()}>重新載入</button><button className="btn btn-secondary ml-2" onClick={()=>auth.signOut()}>登出</button></main>
  if (waiting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ground">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 size={32} className="animate-spin text-brand-primary" aria-hidden="true" />
          <p className="text-sm">載入中…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ground px-4">
        <div role="alert" className="card w-full max-w-md p-7 text-center">
          <AlertCircle size={32} className="mx-auto text-rose-500" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-bold text-ink">載入失敗</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
            讀不到帳號資料，可能是網路不穩，或今天的資料庫用量已滿。請稍後再試。
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button onClick={() => window.location.reload()} className="btn btn-primary">重新載入</button>
            <button onClick={() => auth.signOut()} className="btn btn-secondary">登出</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <ScrollToTop />
      <div className="min-h-screen bg-ground overflow-x-clip relative">


        <div className="flex flex-col min-h-screen">
          <Toaster 
            position="bottom-right" 
            toastOptions={{
              className: '!bg-surface !text-ink !border !border-[var(--ui-line)] !rounded-xl !shadow-lg',
            }}
          />
          <main className="container mx-auto pt-0 pb-4 flex-grow px-2 sm:px-4 md:px-6">
            {!user ? (
              <div className="relative">
                <LabHero slides={MODEL_SLIDES}>
                  <h1 className="font-display font-bold text-ink leading-[1.08] text-[50px] sm:text-6xl lg:text-[76px]">
                    寄生蟲學<br />實驗跑考
                  </h1>
                  <p className="mt-4 text-[17px] leading-relaxed font-medium text-slate-400 max-w-[24em]">
                    看片、認蟲、寫答案，每題 20 秒自動換下一題。用接近正式跑考的節奏練習，Google 帳號登入就能開始。
                  </p>
                    {isInAppBrowser && (
                      <div role="alert" className="mt-6 max-w-md rounded-xl border border-[var(--ui-warn-line)] bg-[var(--ui-warn-tint)] p-4">
                        <p className="font-bold text-amber-500 text-sm">請改用 Safari 或 Chrome 開啟</p>
                        <p className="mt-1 text-[13px] leading-relaxed text-slate-400">
                          {isLineBrowser
                            ? '在 LINE 裡無法使用 Google 登入。請點右下角「⋯」，選「用預設瀏覽器開啟」，再登入。'
                            : 'App 內建的瀏覽器無法使用 Google 登入。請從選單選「在瀏覽器中開啟」（Safari 或 Chrome），再登入。'}
                        </p>
                      </div>
                    )}

                    <button
                      onClick={signIn}
                      className="btn btn-secondary btn-lg mt-7"
                    >
                      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
                      使用 Google 帳號登入
                    </button>
                </LabHero>
                <ol className="max-w-7xl mx-auto px-2 md:px-6 pt-10 grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-10" aria-label="開始使用的步驟">
                    {[
                      ['用 Google 帳號登入', '第一次登入會自動建立帳號。'],
                      ['等管理員核准', '核准制是為了保護題庫，通常很快。'],
                      ['開始練習', '模擬考、自訂範圍、錯題重考，都會記下你的進度。'],
                    ].map(([t, d], i) => (
                      <li key={i} className="flex gap-4">
                        <span className="shrink-0 w-9 h-9 rounded-lg bg-[var(--ui-label)] text-ink font-display font-bold grid place-items-center tnum">{i + 1}</span>
                        <span>
                          <span className="block font-bold text-ink">{t}</span>
                          <span className="block mt-0.5 text-sm leading-relaxed text-slate-500">{d}</span>
                        </span>
                      </li>
                    ))}
                </ol>
              </div>
            ) : userStatus === 'blocked' || userStatus === 'pending' ? (
              <div className="min-h-[70vh] flex items-center justify-center py-10">
                <div className="card w-full max-w-lg p-7 md:p-9">
                  <span className={`w-12 h-12 rounded-xl grid place-items-center ${userStatus === 'blocked' ? 'bg-[var(--ui-danger-tint)] text-rose-500' : 'bg-[var(--ui-warn-tint)] text-amber-500'}`}>
                    {userStatus === 'blocked' ? <AlertCircle size={24} aria-hidden="true" /> : <ShieldAlert size={24} aria-hidden="true" />}
                  </span>
                  <h1 className="mt-5 font-display text-3xl font-bold text-ink">
                    {userStatus === 'blocked' ? '這個帳號已停用' : '帳號審核中'}
                  </h1>
                  <p className="mt-3 text-[15px] leading-relaxed text-slate-400">
                    {userStatus === 'blocked'
                      ? '管理員已停止這個帳號的使用權限。如果你認為這是誤會，請聯絡管理員。'
                      : '帳號已經建立好了，等管理員核准後就能開始使用。'}
                  </p>

                  <dl className="mt-6 rounded-xl bg-[var(--ui-surface-2)] border border-[var(--ui-line-2)] px-4 py-3 text-sm">
                    <div className="flex justify-between gap-4 py-1"><dt className="text-slate-500 shrink-0">登入帳號</dt><dd className="text-ink font-medium truncate">{user?.email}</dd></div>
                  </dl>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button onClick={() => auth.signOut()} className="btn btn-secondary">換一個帳號登入</button>
                  </div>
                  <p className="mt-6 text-[12px] text-slate-600 break-all">帳號 ID：{user?.uid}</p>
                </div>
              </div>
            ) : (
              <>
                <Navigation />
                <CaptureGuard email={user?.email || ''} allowed={!!isAdmin || canCapture} admin={!!isAdmin} />
                <HomePopups />
                <PageGuard>
                <React.Suspense fallback={<LazyFallback />}>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route 
                    path="/admin" 
                    element={isAdmin ? <AdminPanel /> : <Navigate to="/" replace />} 
                  />
                  <Route path="/exam" element={<ExamSession />} />
                  <Route path="/stats" element={<Stats />} />
                  <Route path="/mistakes" element={<MistakesReview />} />
                  <Route path="/bookmarks" element={<Bookmarks />} />
                  <Route path="/learn" element={<LearnLayout />}>
                    <Route index element={<LearnHome />} />
                    {<Route path="gallery" element={<Gallery />} />}
                    <Route path="library" element={<Library />} />
                    <Route path="s/:id" element={<SpeciesPage />} />
                    <Route path="t/:id" element={<TopicPage />} />
                    <Route path="u/:id" element={<UnitPage />} />
                    <Route path="compare" element={<Compare />} />
                    <Route path="cards" element={<Flashcards />} />
                    <Route path="practice" element={<WrittenPractice />} />
                    <Route path="progress" element={<LearnProgress />} />
                    <Route path="identify" element={<Identify />} />
                    <Route path="tutor" element={<Tutor />} />
                    <Route path="portraits" element={<Portraits />} />
                    <Route path="reports" element={<PhotoReports />} />
                    <Route path="sources" element={<Sources />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                </React.Suspense>
                </PageGuard>
              </>
            )}
          </main>

          <footer className="mt-20 border-t border-[var(--ui-line)] bg-[var(--ui-footer)]">
            <div className="max-w-5xl mx-auto px-4 md:px-6 py-10 grid grid-cols-1 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-8 text-[13px] text-slate-500">
              <div>
                <p className="font-bold text-slate-400 mb-2">參考資料（僅供學術用途）</p>
                <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                  <li>衛生福利部疾病管制署（2025）。人體腸道原蟲、蠕蟲卵及幼蟲單張圖譜。</li>
                  <li>衛生福利部疾病管制署（2025）。人體血液寄生蟲單張圖譜。</li>
                  <li>衛生福利部疾病管制署（2025）。人體血液寄生蟲圖譜。</li>
                  <li>衛生福利部疾病管制署（2025）。人體腸道寄生蟲圖譜。</li>
                  <li>Centers for Disease Control and Prevention. (n.d.). <a href="https://www.cdc.gov/index.html" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2 hover:text-brand-primary">CDC home</a>. Retrieved June 24, 2026.</li>
                  <li>Centers for Disease Control and Prevention. (n.d.). <a href="https://www.cdc.gov/dpdx/" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2 hover:text-brand-primary">DPDx – Laboratory Identification of Parasites of Public Health Concern</a>.</li>
                  <li>自編筆記。</li>
                </ol>
                {user && userStatus === 'active' && (
                  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                    <button data-leaves onClick={() => window.dispatchEvent(new Event('open-tour'))} className="text-ink underline underline-offset-2 hover:text-brand-primary">使用導覽</button>
                    <button onClick={() => window.dispatchEvent(new Event('open-changelog'))} className="text-ink underline underline-offset-2 hover:text-brand-primary">更新日誌</button>
                    <a href="#/learn/sources" className="text-ink underline underline-offset-2 hover:text-brand-primary">參考資料與圖片來源</a>
                  </p>
                )}
              </div>
              <div className="md:text-right space-y-1.5">
                <p className="font-display text-base font-bold text-ink">寄生蟲學跑考</p>
                <p>© 2026</p>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </Router>
  );
}

