// Spaced review for the mistakes notebook, scheduled with the FSRS-5 memory model
// (see ./fsrs.ts). Each mistake keeps a memory state:
//   stability  S – days until the chance of remembering drops to 90 %
//   difficulty D – 1…10, rises every time the question is missed
// After each saved exam the state is updated and the next review is set for the
// day the predicted recall falls to TARGET_RETENTION.
//
// Ratings come from the exam (there is no self-rating):
//   wrong                                   -> Again
//   typing / handwriting, only Chinese name -> Hard
//   otherwise correct                       -> Good
//
// A question leaves the notebook once its stability reaches GRADUATE_DAYS.

import { initState, intervalFor, retrievability, review, type Rating } from './fsrs';

export const TARGET_RETENTION = 0.9;
export const GRADUATE_DAYS = 30;
const MAX_INTERVAL = 365;
const DAY = 24 * 60 * 60 * 1000;

export interface ReviewState {
  fsrsS?: number;
  fsrsD?: number;
  lastReviewAt?: any;
  lastAttemptedAt?: any;
  reps?: number;
  lapses?: number;
  intervalDays?: number;
  dueAt?: any; // Firestore Timestamp | Date | undefined (older docs have none)
}

export function toDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v.seconds === 'number') return new Date(v.seconds * 1000);
  return null;
}

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

/** Update the memory state for one answer. Returns null when the question should leave the notebook. */
export function schedule(prev: ReviewState | undefined, rating: Rating, now = new Date()) {
  const hasState = typeof prev?.fsrsS === 'number' && typeof prev?.fsrsD === 'number';
  let state;
  if (!prev) {
    // A brand-new mistake
    state = initState(rating);
  } else if (!hasState) {
    // Saved before FSRS was added: count the earlier wrong answer, then this one
    const last = toDate(prev.lastAttemptedAt);
    const elapsed = last ? (now.getTime() - last.getTime()) / DAY : 1;
    state = review(initState(1), rating, elapsed);
  } else {
    const last = toDate(prev!.lastReviewAt) || toDate(prev!.lastAttemptedAt);
    const elapsed = last ? (now.getTime() - last.getTime()) / DAY : 1;
    state = review({ s: prev!.fsrsS!, d: prev!.fsrsD! }, rating, elapsed);
  }

  if (rating !== 1 && state.s >= GRADUATE_DAYS) return null;

  const intervalDays = Math.min(MAX_INTERVAL, Math.max(1, Math.round(intervalFor(state.s, TARGET_RETENTION))));
  const due = startOfDay(new Date(now.getTime() + intervalDays * DAY));
  return {
    fsrsS: Number(state.s.toFixed(4)),
    fsrsD: Number(state.d.toFixed(4)),
    reps: (prev?.reps || 0) + 1,
    lapses: (prev?.lapses || 0) + (rating === 1 ? 1 : 0),
    intervalDays,
    lastReviewAt: now,
    dueAt: due,
  };
}

/** Rating for a saved answer. */
export function ratingFor(correct: boolean, score?: number, answerMode?: string): Rating {
  if (!correct) return 1;
  if (answerMode && answerMode !== 'paper' && score === 1) return 2;
  return 3;
}

/** Docs saved before scheduling existed have no dueAt and count as due. */
export function isDue(m: ReviewState, now = new Date()): boolean {
  const d = toDate(m.dueAt);
  return !d || d.getTime() <= now.getTime();
}

/** Predicted chance of recalling it right now (null when unknown). */
export function recallNow(m: ReviewState, now = new Date()): number | null {
  if (typeof m.fsrsS !== 'number') return null;
  const last = toDate(m.lastReviewAt) || toDate(m.lastAttemptedAt);
  if (!last) return null;
  return retrievability((now.getTime() - last.getTime()) / DAY, m.fsrsS);
}

/** Most at risk of being forgotten first (lowest predicted recall), then the rest. */
export function orderForReview<T extends ReviewState>(items: T[], now = new Date()): T[] {
  const key = (m: T) => recallNow(m, now) ?? -1; // unknown state = review first
  const due = items.filter(m => isDue(m, now)).sort((a, b) => key(a) - key(b));
  const later = items.filter(m => !isDue(m, now)).sort((a, b) => key(a) - key(b));
  return [...due, ...later];
}

export function describeDue(m: ReviewState, now = new Date()): string {
  const d = toDate(m.dueAt);
  if (!d || d.getTime() <= now.getTime()) return '今天該複習';
  const days = Math.round((d.getTime() - startOfDay(now).getTime()) / DAY);
  if (days <= 1) return '明天複習';
  return `${days} 天後複習`;
}

/** 0…1 progress toward leaving the notebook. */
export function graduationProgress(m: ReviewState): number {
  if (typeof m.fsrsS !== 'number') return 0;
  return Math.min(1, Math.log(1 + m.fsrsS) / Math.log(1 + GRADUATE_DAYS));
}
