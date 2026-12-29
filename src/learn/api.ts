import {extra,mergeAdded,getUpload} from '../addedPhotos';
// Reads the learning-zone content from /api/learn with the signed-in user's token.
// JSON is kept in memory for the session; images become object URLs (fetched
// with the token, because <img src> cannot send an Authorization header).
import { useEffect, useState } from 'react';
import { currentUser, isGuest } from '../lib/session';
import type { CompareData, LearnIndex, SpeciesDoc, TopicDoc, WrittenQuestion, Card, Variant } from './types';

export class LearnError extends Error {
  code: 'signed-out' | 'not-approved' | 'network' | 'not-found' | 'server';
  constructor(code: LearnError['code'], message: string) { super(message); this.code = code; }
}

export async function authHeaders(force = false): Promise<Record<string, string>> {
  
  if (import.meta.env.DEV && import.meta.env.VITE_LEARN_PREVIEW === '1') return {};
  if (isGuest()) return {};
  const u = currentUser();
  if (!u) throw new LearnError('signed-out', '請先登入。');
  return { Authorization: `Bearer ${await u.getIdToken(force)}` };
}

// A visitor without an account needs a pass from the site first; the browser keeps it as a cookie.
let passRequest: Promise<unknown> | null = null;
const newGuestPass = () => passRequest ??= fetch('/api/guest-pass', { method: 'POST' }).finally(() => { passRequest = null; });

export async function fetchWithAuth(url: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers || {}), ...(await authHeaders()) } });
    if (res.status === 401 && isGuest()) await newGuestPass();
    if (res.status === 401) res = await fetch(url, { ...init, headers: { ...(init.headers || {}), ...(await authHeaders(true)) } });
  } catch {
    throw new LearnError('network', '網路連線有問題，請稍後再試。');
  }
  if (res.status === 403) throw new LearnError('not-approved', '帳號還沒通過審核，暫時無法使用學習區。');
  if (res.status === 404) throw new LearnError('not-found', '找不到這份內容。');
  if (!res.ok) {
    let msg = `讀取失敗（HTTP ${res.status}）。`;
    try { const j = await res.json(); if (j?.error) msg = j.error; } catch { /* ignore */ }
    throw new LearnError('server', msg);
  }
  return res;
}

export const learnUrl = (path: string) => `/api/learn?path=${encodeURIComponent(path)}`;

const jsonMemo = new Map<string, Promise<any>>();
export function getContent<T>(path: string): Promise<T> {
  let p = jsonMemo.get(path);
  if (!p) {
    p = fetchWithAuth(learnUrl(path)).then(r => r.json()).then(v=>mergeAdded(path,v));
    p.catch(() => jsonMemo.delete(path));
    jsonMemo.set(path, p);
  }
  return p;
}

export const getIndex = () => getContent<LearnIndex>('index.json');
export const getSpecies = (id: string) => getContent<SpeciesDoc>(`species/${id}.json`);
export const getTopic = (id: string) => getContent<TopicDoc>(`topics/${id}.json`);
export const getQuestions = () => getContent<{ questions: WrittenQuestion[] }>('questions.json').then(d => d.questions);
export const getCards = () => getContent<{ cards: Card[]; variants: Variant[] }>('cards.json');
export const getCompare = () => getContent<CompareData>('compare.json');

/** Forget everything (sign-out). */
export function clearLearnCache() {
  jsonMemo.clear();
  for (const p of imgMemo.values()) p.promise.then(u => URL.revokeObjectURL(u)).catch(() => {});
  imgMemo.clear();
}

// ---------------------------------------------------------------- images
/** Ids of photos kept in the second archive. Until the bank has loaded, /api/learn redirects there. */
const second = new Set<string>();
export const markSecondArchive = (ids: string[]) => ids.forEach(id => second.add(id));
const photoUrl = (id: string, path: string) => second.has(id) ? `/api/learn-photos?path=${encodeURIComponent(path)}` : learnUrl(path);

interface Picture { promise: Promise<string>; holders: number; start: (() => void) | null; drop: () => void }
const imgMemo = new Map<string, Picture>();
const MAX_PARALLEL = 6;
let active = 0;
const waiting: Picture[] = [];
function pump() {
  while (active < MAX_PARALLEL && waiting.length) waiting.shift()!.start!();
}

async function download(file: string): Promise<string> {
  const thumb=file.startsWith('thumb/');
  const id=file.split('/').pop()!.split('.')[0];
  if(extra.has(id))return getUpload(id,thumb)
  const r=await fetchWithAuth(photoUrl(id,thumb?file:'img/'+file))
  return URL.createObjectURL(await r.blob())
}

function picture(file: string): Picture {
  let p = imgMemo.get(file);
  if (p) return p;
  const forget = () => { if (imgMemo.get(file) === p) imgMemo.delete(file); };
  let resolve!: (url: string) => void, reject!: (e: unknown) => void;
  const promise = new Promise<string>((a, b) => { resolve = a; reject = b; });
  p = {
    promise, holders: 0,
    start: () => {
      p!.start = null;
      active++;
      download(file).then(resolve, reject).finally(() => { active--; pump(); });
    },
    drop: () => {
      waiting.splice(waiting.indexOf(p!), 1);
      forget();
      reject(new Error('不再需要這張圖片'));
    },
  };
  promise.catch(forget);
  imgMemo.set(file, p);
  waiting.push(p);
  pump();
  return p;
}

/**
 * A picture for something on screen. Call `release` when it is scrolled away or removed:
 * a download that has not started yet is then dropped, so it does not hold up what is on screen now.
 */
export function holdImage(file: string): { promise: Promise<string>; release: () => void } {
  const p = picture(file);
  p.holders++;
  let held = true;
  return {
    promise: p.promise,
    release: () => {
      if (!held) return;
      held = false;
      if (--p.holders === 0 && p.start) p.drop();
    },
  };
}

/** A picture that is wanted whatever is on screen, such as the next exam question. Never dropped. */
export const getImage = (file: string): Promise<string> => holdImage(file).promise;

export function useLearnImage(file: string | null | undefined) {
  const [state, setState] = useState<{ file?: string | null; url: string | null; error: boolean }>({ url: null, error: false });
  useEffect(() => {
    if (!file) return;
    let alive = true;
    const { promise, release } = holdImage(file);
    promise.then(url => alive && setState({ file, url, error: false }), () => alive && setState({ file, url: null, error: true }));
    return () => { alive = false; release(); };
  }, [file]);
  return state.file === file ? state : { url: null, error: false };
}

/** Loads a promise-returning resource; re-runs when `key` changes. */
export function useAsync<T>(fn: () => Promise<T>, key: any[]): { data: T | null; error: LearnError | Error | null; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ data: T | null; error: any; loading: boolean }>({ data: null, error: null, loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(s => ({ data: s.data, error: null, loading: true }));
    fn().then(data => alive && setState({ data, error: null, loading: false }))
      .catch(error => alive && setState({ data: null, error, loading: false }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...key, n]);
  return { ...state, reload: () => setN(x => x + 1) };
}

// ---------------------------------------------------------------- AI tutor
export interface TutorPassage { n: number; kind: 'species' | 'topic'; id: string; title: string; ref: any; text: string }
export async function askTutor(question: string, mode: 'answer' | 'search' = 'answer'): Promise<{ passages: TutorPassage[]; answer?: string; aiAvailable: boolean; aiNotAllowed?: boolean; aiError?: string }> {
  const res = await fetchWithAuth('/api/tutor', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, mode }),
  });
  return res.json();
}

// ---------------------------------------------------------------- second opinion on a photo
export interface SecondOpinionReply { parasite: boolean; candidates: { key: string; zh: string }[]; seen: string; model: string; company: string }
/** Who would receive a photo; empty when the feature is off. */
export const secondOpinionFrom = (): Promise<string[]> => fetchWithAuth('/api/second-opinion').then(r => r.json()).then(d => d.companies || []);
/** Sends the circled part of a photo to an outside AI. Call only when the person has pressed the button. */
export const askSecondOpinion = (image: string): Promise<SecondOpinionReply> => postPhoto({ image });
export interface ComparisonReply { ranking: string[]; sure: number; seen: string; model: string; company: string }
/** Has the same photo weighed against a few names, each with the ids of known photos. */
export const compareSecondOpinion = (image: string, compare: { key: string; photos: string[] }[]): Promise<ComparisonReply> => postPhoto({ image, compare });
const postPhoto = (body: object) => fetchWithAuth('/api/second-opinion', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json());
