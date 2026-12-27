// Bookmarked questions with a personal note.
// Firestore: bookmarks/{uid}_{questionId} = { userId, questionId, note, createdAt, updatedAt }
// Loaded once per session and shared by every component through a tiny store.
import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from './store';
import { db } from './firebase';
import { currentUser } from './session';

export interface Bookmark { questionId: string; note: string; createdAt?: any; updatedAt?: any }

let store: Map<string, Bookmark> | null = null;
let loadingFor: string | null = null;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(fn => fn());

function ensureLoaded(): Promise<void> {
  const uid = currentUser()?.uid;
  if (!uid) { store = new Map(); return Promise.resolve(); }
  if (store && loadingFor === uid) return loadPromise || Promise.resolve();
  loadingFor = uid;
  loadPromise = getDocs(query(collection(db, 'bookmarks'), where('userId', '==', uid)))
    .then(snap => {
      store = new Map(snap.docs.map(d => {
        const x = d.data() as any;
        return [x.questionId, { questionId: x.questionId, note: x.note || '', createdAt: x.createdAt, updatedAt: x.updatedAt }];
      }));
    })
    .catch(err => { console.error('Load bookmarks failed:', err); store = new Map(); })
    .finally(emit);
  return loadPromise;
}

const ref = (qid: string) => doc(db, 'bookmarks', `${currentUser()!.uid}_${qid}`);

export async function addBookmark(qid: string, note = '') {
  await ensureLoaded();
  const prev = store!.get(qid);
  store!.set(qid, { questionId: qid, note: prev?.note ?? note, createdAt: prev?.createdAt ?? new Date(), updatedAt: new Date() });
  emit();
  try {
    await setDoc(ref(qid), {
      userId: currentUser()!.uid, questionId: qid, note: prev?.note ?? note,
      createdAt: prev?.createdAt ?? serverTimestamp(), updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (e) {
    if (prev) store!.set(qid, prev); else store!.delete(qid);
    emit();
    throw e;
  }
}

export async function removeBookmark(qid: string) {
  await ensureLoaded();
  const prev = store!.get(qid);
  store!.delete(qid);
  emit();
  try { await deleteDoc(ref(qid)); }
  catch (e) { if (prev) store!.set(qid, prev); emit(); throw e; }
  return prev;
}

/** Saving a note also bookmarks the question. */
export async function saveNote(qid: string, note: string) {
  await ensureLoaded();
  const prev = store!.get(qid);
  const text = note.slice(0, 2000);
  store!.set(qid, { questionId: qid, note: text, createdAt: prev?.createdAt ?? new Date(), updatedAt: new Date() });
  emit();
  await setDoc(ref(qid), {
    userId: currentUser()!.uid, questionId: qid, note: text,
    ...(prev ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function restoreBookmark(b: Bookmark) {
  await addBookmark(b.questionId, b.note);
  if (b.note) await saveNote(b.questionId, b.note);
}

export function useBookmarks() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force(n => n + 1);
    listeners.add(fn);
    ensureLoaded();
    return () => { listeners.delete(fn); };
  }, []);
  return { ready: store !== null, map: store || new Map<string, Bookmark>() };
}
