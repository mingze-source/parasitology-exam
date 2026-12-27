// Which Gemini model answers. Google retires model names (gemini-2.5-flash stopped working for new
// keys), and the free tier gives every model its own daily allowance. So the models are tried in turn,
// and one that is used up is left alone for a while. Flash-Lite goes first: on the live site it
// answered in 1 to 3 seconds, while Flash often took more than 11 (2026-12-24).
// Free tier read by others in Oct 2026: Flash about 20 answers a day each, Flash-Lite about 500.
// Google changes this; the real numbers of the key are at https://aistudio.google.com/rate-limit
export const GEMINI_MODELS = [
  "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite", "gemini-flash-latest",
];

const text = (e: any) => String(e?.message || e);
export const modelGone = (e: any) => /\b404\b|NOT_FOUND|no longer available|not found|is not supported/i.test(text(e));
export const overQuota = (e: any) => /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(text(e));
const busy = (e: any) => /\b50[03]\b|UNAVAILABLE|INTERNAL|overloaded|high demand/i.test(text(e));
const usedUpToday = (e: any) => /per_?day/i.test(text(e));

const restUntil = new Map<string, number>();

// The function has 30 seconds. A model that is slow gets 11 of them, then a quick one takes over.
const FIRST_MS = 11_000;
const ALL_MS = 25_000;
const slow = (e: any) => /TimeoutError|AbortError/.test(String(e?.name)) || /aborted|timeout|timed out/i.test(text(e));
const quick = (model: string) => model.includes("lite");

/** Calls `ask` with one model after another until one answers. `ask` must stop when its signal fires. */
export async function withModel<T>(ask: (model: string, signal: AbortSignal) => Promise<T>, models = GEMINI_MODELS, now = Date.now): Promise<T> {
  const order = [...new Set([...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []), ...models])];
  const rested = order.filter(m => (restUntil.get(m) || 0) <= now());
  const start = now();
  let last: any = null, late = false;
  for (const model of rested.length ? rested : order.slice(-1)) {
    if (late && !quick(model)) continue;
    const left = ALL_MS - (now() - start);
    if (left < 2000) break;
    try {
      return await ask(model, AbortSignal.timeout(late ? left : Math.min(left, FIRST_MS)));
    } catch (e: any) {
      last = e;
      console.warn(`[gemini] ${model} after ${now() - start} ms: ${text(e).slice(0, 200)}`);
      if (slow(e)) { late = true; restUntil.set(model, now() + 10 * 60_000); continue; }
      if (modelGone(e)) restUntil.set(model, now() + 6 * 3600_000);
      else if (overQuota(e)) restUntil.set(model, now() + (usedUpToday(e) ? 20 : 1) * 60_000);
      else if (busy(e)) restUntil.set(model, now() + 60_000);
      else throw e; // key or network problem: trying other models won't help
    }
  }
  throw last;
}

// Most answers take 1 to 3 seconds, a few took 7 to 11 (live site, 2026-12-24)
export const BACKUP_MODEL = "gemini-3.1-flash-lite";
const BACKUP_AFTER_MS = 4_500;

/** Like withModel, but when no answer has come after a few seconds the backup is asked too, and the first answer wins. */
export async function firstAnswer<T>(ask: (model: string, signal: AbortSignal) => Promise<T>, models = GEMINI_MODELS, backup = BACKUP_MODEL, after = BACKUP_AFTER_MS): Promise<T> {
  const done = new AbortController();
  const until = (signal: AbortSignal) => AbortSignal.any([signal, done.signal]);
  let timer: any, started = false;
  const main = withModel(async (m, signal) => {
    try {
      return await ask(m, until(signal));
    } catch (e) {
      // cancelled because the backup answered: the model is not at fault, so it must not be rested
      throw done.signal.aborted ? new Error("already answered") : e;
    }
  }, models);
  const second = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      started = true;
      if ((restUntil.get(backup) || 0) > Date.now()) return reject(new Error("backup is resting"));
      ask(backup, until(AbortSignal.timeout(ALL_MS - after))).then(resolve, reject);
    }, after);
    // When every model has failed before that, there is nothing to wait for: the backup is one of them
    main.catch(e => { if (!started) { clearTimeout(timer); reject(e); } });
  });
  second.catch(() => {});
  try {
    return await Promise.any([main, second]);
  } catch (e: any) {
    throw e?.errors?.[0] || e; // the message of the main attempt says what is wrong
  } finally {
    clearTimeout(timer);
    done.abort();
  }
}
