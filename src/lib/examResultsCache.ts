// The signed-in student's saved exams, downloaded once per visit and shared by
// the home page, the statistics page and "考前衝刺". Each saved exam costs one
// Firestore read, so re-reading the whole list on every page view adds up fast
// against the free daily quota.
import { collection, getDocs, query, where } from './store';
import { db } from './firebase';
import { currentUser } from './session';

let cachedFor: string | null = null;
let cached: Promise<any[]> | null = null;

const millis = (t: any) => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);

/** Newest first. */
export function getMyExamResults(): Promise<any[]> {
  const uid = currentUser()?.uid;
  if (!uid) return Promise.resolve([]);
  if (cached && cachedFor === uid) return cached;
  cachedFor = uid;
  const request = getDocs(query(collection(db, 'examResults'), where('userId', '==', uid)))
    .then(snap => snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a: any, b: any) => millis(b.timestamp) - millis(a.timestamp)));
  cached = request;
  request.catch(() => { if (cached === request) cached = null; }); // let the next call retry
  return request;
}

/** Call after saving a new exam. */
export function invalidateExamResults(): void {
  cached = null;
  cachedFor = null;
}
