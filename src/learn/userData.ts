// Per-user learning-zone data in Firestore (see firestore.rules → "Learning zone").
// Each collection is read once per session and shared through a tiny store.
import { useEffect, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where,
} from '../lib/store';
import { db } from '../lib/firebase';
import { currentUser, isGuest } from '../lib/session';
import { initState, review, intervalFor, type Rating } from '../lib/fsrs';
import { toDate } from '../lib/review';
import { touring } from '../tour/flag';

const uid = () => currentUser()?.uid || '';

// ------------------------------------------------------------ generic store
function createStore<T>(load: (uid: string) => Promise<Map<string, T>>) {
  let map: Map<string, T> | null = null;
  let owner = '';
  let pending: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(f => f());
  const ensure = () => {
    const u = uid();
    if (!u) { map = new Map(); return Promise.resolve(); }
    if (map && owner === u) return pending || Promise.resolve();
    owner = u;
    pending = load(u).then(m => { map = m; }).catch(e => { console.error('Load learn data failed:', e); map = new Map(); }).finally(emit);
    return pending;
  };
  return {
    ensure,
    get: () => map,
    set(key: string, value: T | null) {
      if (!map) map = new Map();
      if (value === null) map.delete(key); else map.set(key, value);
      emit();
    },
    reset() { map = null; owner = ''; pending = null; emit(); },
    use() {
      const [, force] = useState(0);
      useEffect(() => {
        const f = () => force(n => n + 1);
        listeners.add(f);
        ensure();
        return () => { listeners.delete(f); };
      }, []);
      return { ready: map !== null, map: map || new Map<string, T>() };
    },
  };
}

// ------------------------------------------------------------ notes, tags, 重點複習, hidden photos
export interface LearnNote { speciesId: string; note: string; tags: string[]; keyReview: boolean; hiddenPhotos: string[] }
const notesStore = createStore<LearnNote>(async u => {
  const snap = await getDocs(query(collection(db, 'learnNotes'), where('userId', '==', u)));
  return new Map(snap.docs.map(d => {
    const x = d.data() as any;
    return [x.speciesId, { speciesId: x.speciesId, note: x.note || '', tags: x.tags || [], keyReview: !!x.keyReview, hiddenPhotos: x.hiddenPhotos || [] }];
  }));
});
export const useLearnNotes = () => notesStore.use();
export const emptyNote = (speciesId: string): LearnNote => ({ speciesId, note: '', tags: [], keyReview: false, hiddenPhotos: [] });

export async function saveLearnNote(speciesId: string, patch: Partial<Omit<LearnNote, 'speciesId'>>) {
  await notesStore.ensure();
  const prev = notesStore.get()?.get(speciesId) || emptyNote(speciesId);
  const next: LearnNote = { ...prev, ...patch, speciesId };
  next.note = next.note.slice(0, 4000);
  next.tags = [...new Set(next.tags.map(t => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 30);
  next.hiddenPhotos = next.hiddenPhotos.slice(0, 400);
  notesStore.set(speciesId, next);
  try {
    await setDoc(doc(db, 'learnNotes', `${uid()}_${speciesId}`), {
      userId: uid(), speciesId, note: next.note, tags: next.tags, keyReview: next.keyReview, hiddenPhotos: next.hiddenPhotos, updatedAt: serverTimestamp(),
    });
  } catch (e) {
    notesStore.set(speciesId, prev);
    throw e;
  }
}

// ------------------------------------------------------------ 我的圖片
export interface UserPhoto { id: string; speciesId: string; dataUrl: string; caption: string; source: string; createdAt: any }
const photoStore = createStore<UserPhoto>(async u => {
  const snap = await getDocs(query(collection(db, 'userPhotos'), where('userId', '==', u)));
  return new Map(snap.docs.map(d => [d.id, { id: d.id, ...(d.data() as any) }]));
});
export const useUserPhotos = () => photoStore.use();

/** Shrinks the picture to at most 1200 px and ~300 KB (JPEG), so it fits in one Firestore document. */
export async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  let maxSide = 1200;
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.7, 0.6]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (url.length <= 390000) return url;
    }
    maxSide = Math.round(maxSide * 0.75);
  }
  throw new Error('圖片太大，請先裁切後再上傳。');
}

export async function addUserPhoto(speciesId: string, file: File, caption: string, source: string) {
  const dataUrl = await compressImage(file);
  const data = { userId: uid(), speciesId, dataUrl, caption: caption.slice(0, 200), source: source.slice(0, 200), createdAt: serverTimestamp() };
  const ref = await addDoc(collection(db, 'userPhotos'), data);
  photoStore.set(ref.id, { id: ref.id, ...data, createdAt: new Date() });
}
export async function updateUserPhoto(id: string, caption: string, source: string) {
  await updateDoc(doc(db, 'userPhotos', id), { caption: caption.slice(0, 200), source: source.slice(0, 200) });
  const prev = photoStore.get()?.get(id);
  if (prev) photoStore.set(id, { ...prev, caption, source });
}
export async function deleteUserPhoto(id: string) {
  await deleteDoc(doc(db, 'userPhotos', id));
  photoStore.set(id, null);
}

// ------------------------------------------------------------ 圖片待更正
export interface PhotoReport {
  id: string; userId: string; email: string; targetType: 'question' | 'figure'; targetId: string; imageUrl: string;
  label: string; reason: string; status: 'open' | 'resolved' | 'rejected' | 'withdrawn'; adminNote?: string; createdAt: any; updatedAt: any;
}
export async function reportPhoto(r: { targetType: 'question' | 'figure'; targetId: string; imageUrl: string; label: string; reason: string }) {
  if (isGuest()) throw new Error('請先登入，才能把回報送給管理員。'); // a guest's records never leave the browser
  await addDoc(collection(db, 'photoReports'), {
    userId: uid(), email: currentUser()?.email || '', targetType: r.targetType, targetId: r.targetId.slice(0, 200),
    imageUrl: r.imageUrl.slice(0, 2000), label: r.label.slice(0, 300), reason: r.reason.slice(0, 1000), status: 'open',
    adminNote: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}
export async function listMyReports(): Promise<PhotoReport[]> {
  const snap = await getDocs(query(collection(db, 'photoReports'), where('userId', '==', uid())));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0));
}
export async function listAllReports(): Promise<PhotoReport[]> {
  const snap = await getDocs(query(collection(db, 'photoReports'), orderBy('createdAt', 'desc'), limit(300)));
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
}
export async function setReportStatus(id: string, status: PhotoReport['status'], adminNote?: string) {
  await updateDoc(doc(db, 'photoReports', id), { status, ...(adminNote !== undefined ? { adminNote } : {}), updatedAt: serverTimestamp() });
}
export async function updateMyReport(id: string, reason: string, status: 'open' | 'withdrawn') {
  await updateDoc(doc(db, 'photoReports', id), { reason: reason.slice(0, 1000), status, updatedAt: serverTimestamp() });
}
export async function deleteReport(id: string) { await deleteDoc(doc(db, 'photoReports', id)); }

// ------------------------------------------------------------ 筆試題紀錄
export interface WrittenRecord { questionId: string; species: string[]; unit: string | null; attempts: number; correct: number; lastCorrect: boolean; lastAt: any }
const writtenStore = createStore<WrittenRecord>(async u => {
  const snap = await getDocs(query(collection(db, 'writtenAnswers'), where('userId', '==', u)));
  return new Map(snap.docs.map(d => { const x = d.data() as any; return [x.questionId, x as WrittenRecord]; }));
});
export const useWrittenRecords = () => writtenStore.use();
export async function recordWritten(questionId: string, correct: boolean, species: string[], unit: string | null) {
  if (touring.on) return;
  await writtenStore.ensure();
  const prev = writtenStore.get()?.get(questionId);
  const next: WrittenRecord = {
    questionId, species: species.slice(0, 10), unit, attempts: (prev?.attempts || 0) + 1,
    correct: (prev?.correct || 0) + (correct ? 1 : 0), lastCorrect: correct, lastAt: new Date(),
  };
  writtenStore.set(questionId, next);
  await setDoc(doc(db, 'writtenAnswers', `${uid()}_${questionId}`), { ...next, userId: uid(), lastAt: serverTimestamp() });
}

// ------------------------------------------------------------ 速記卡 FSRS
export interface CardState { cardId: string; species: string[]; fsrsS: number; fsrsD: number; reps: number; lapses: number; intervalDays: number; lastReviewAt: any; dueAt: any; lastRating: number }
const cardStore = createStore<CardState>(async u => {
  const snap = await getDocs(query(collection(db, 'cardReviews'), where('userId', '==', u)));
  return new Map(snap.docs.map(d => { const x = d.data() as any; return [x.cardId, x as CardState]; }));
});
export const useCardStates = () => cardStore.use();
const DAY = 86400000;
export function cardDue(s: CardState | undefined, now = new Date()) {
  if (!s) return true;
  const d = toDate(s.dueAt);
  return !d || d.getTime() <= now.getTime();
}
export async function rateCard(cardId: string, species: string[], rating: Rating) {
  await cardStore.ensure();
  const prev = cardStore.get()?.get(cardId);
  const now = new Date();
  let state;
  if (!prev) state = initState(rating);
  else {
    const last = toDate(prev.lastReviewAt);
    state = review({ s: prev.fsrsS, d: prev.fsrsD }, rating, last ? (now.getTime() - last.getTime()) / DAY : 1);
  }
  // "Again" comes back in the same session (10 min); otherwise follow the FSRS interval at 90 % retention
  const intervalDays = rating === 1 ? 0 : Math.min(365, Math.max(1, Math.round(intervalFor(state.s, 0.9))));
  const due = rating === 1 ? new Date(now.getTime() + 10 * 60000) : (() => { const d = new Date(now.getTime() + intervalDays * DAY); d.setHours(0, 0, 0, 0); return d; })();
  const next: CardState = {
    cardId, species: species.slice(0, 10), fsrsS: Number(state.s.toFixed(4)), fsrsD: Number(state.d.toFixed(4)),
    reps: (prev?.reps || 0) + 1, lapses: (prev?.lapses || 0) + (rating === 1 ? 1 : 0), intervalDays, lastReviewAt: now, dueAt: due, lastRating: rating,
  };
  cardStore.set(cardId, next);
  await setDoc(doc(db, 'cardReviews', `${uid()}_${cardId}`), { ...next, userId: uid() });
  return next;
}

// ------------------------------------------------------------ reading progress, tour, daily species
export interface LearnProgress { viewed: Record<string, number>; passed?: Record<string, number>; tourVersion?: number; dailyMutedUntil?: number; seenChangelog?: string }
let progress: LearnProgress | null = null;
let progressOwner = '';
const progressListeners = new Set<() => void>();
export async function loadProgress(): Promise<LearnProgress> {
  const u = uid();
  if (!u) return { viewed: {} };
  if (progress && progressOwner === u) return progress;
  try {
    const snap = await getDoc(doc(db, 'learnProgress', u));
    progress = snap.exists() ? { viewed: {}, ...(snap.data() as any) } : { viewed: {} };
  } catch (e) {
    console.warn('Load learn progress failed:', e);
    progress = { viewed: {} };
  }
  progressOwner = u;
  progressListeners.forEach(f => f());
  return progress!;
}
export async function saveProgress(patch: Partial<LearnProgress>) {
  const cur = await loadProgress();
  progress = { ...cur, ...patch, viewed: { ...cur.viewed, ...(patch.viewed || {}) }, passed: { ...(cur.passed || {}), ...(patch.passed || {}) } };
  progressListeners.forEach(f => f());
  try {
    await setDoc(doc(db, 'learnProgress', uid()), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
  } catch (e) { console.warn('Save learn progress failed:', e); }
}
/** All items of a species' 隨堂測驗 answered correctly in one round. */
export function markPassed(speciesId: string) {
  if (touring.on) return;
  return saveProgress({ passed: { [speciesId]: Date.now() } });
}
export function markViewed(speciesId: string) {
  if (touring.on) return;
  return saveProgress({ viewed: { [speciesId]: Date.now() } });
}
export function useLearnProgress() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(n => n + 1);
    progressListeners.add(f);
    loadProgress();
    return () => { progressListeners.delete(f); };
  }, []);
  return progress && progressOwner === uid() ? progress : null;
}

// ------------------------------------------------------------ hotspots drawn by admins
export async function loadAnnotations(file: string): Promise<{ x: number; y: number; label: string; note?: string }[] | null> {
  try {
    const snap = await getDoc(doc(db, 'annotations', file.replace(/\.webp$/, '')));
    return snap.exists() ? ((snap.data() as any).hotspots || []) : null;
  } catch { return null; }
}
export async function saveAnnotations(file: string, hotspots: { x: number; y: number; label: string; note?: string }[]) {
  await setDoc(doc(db, 'annotations', file.replace(/\.webp$/, '')), { hotspots, updatedAt: serverTimestamp(), updatedBy: currentUser()?.email || '' });
}

// ------------------------------------------------------------ announcements
export interface Announcement { id: string; title: string; body: string; createdAt: any; pinned?: boolean }
export async function listAnnouncements(n = 5): Promise<Announcement[]> {
  try {
    const snap = await getDocs(query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(n)));
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch { return []; }
}
export async function addAnnouncement(title: string, body: string) {
  await addDoc(collection(db, 'announcements'), { title: title.slice(0, 120), body: body.slice(0, 2000), createdAt: serverTimestamp() });
}
export async function deleteAnnouncement(id: string) { await deleteDoc(doc(db, 'announcements', id)); }

// ------------------------------------------------------------ admin settings: lecture video links per unit
export async function loadUnitVideos(): Promise<Record<string, string>> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'learn'));
    return snap.exists() ? ((snap.data() as any).videos || {}) : {};
  } catch { return {}; }
}
export async function saveUnitVideos(videos: Record<string, string>) {
  await setDoc(doc(db, 'meta', 'learn'), { videos, updatedAt: serverTimestamp() }, { merge: true });
}

export function resetLearnUserData() {
  notesStore.reset(); photoStore.reset(); writtenStore.reset(); cardStore.reset();
  progress = null; progressOwner = '';
}
