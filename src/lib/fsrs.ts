// FSRS-5 (Free Spaced Repetition Scheduler), the memory model used by Anki.
// Formulas and default parameters follow the open-spaced-repetition reference
// implementation (https://github.com/open-spaced-repetition). Re-implemented
// here so the site needs no extra package.
//
//   R(t, S)  = (1 + F·t/S)^C          probability of recall after t days
//   S        stability: days until R drops to 90 %
//   D        difficulty: 1 (easy) … 10 (hard)
//   Ratings: 1 Again (wrong), 2 Hard, 3 Good, 4 Easy

export type Rating = 1 | 2 | 3 | 4;
export interface MemoryState { s: number; d: number }

export const DEFAULT_W = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
];
const DECAY = -0.5;
const FACTOR = 19 / 81; // so that R(S, S) = 0.9

const clampD = (d: number) => Math.min(10, Math.max(1, d));
const clampS = (s: number) => Math.max(0.01, s);

export function retrievability(elapsedDays: number, s: number): number {
  return Math.pow(1 + FACTOR * Math.max(0, elapsedDays) / s, DECAY);
}

/** Days until recall probability falls to `retention`. */
export function intervalFor(s: number, retention = 0.9): number {
  return (s / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
}

function initD(g: Rating, w = DEFAULT_W) { return clampD(w[4] - Math.exp(w[5] * (g - 1)) + 1); }

export function initState(g: Rating, w = DEFAULT_W): MemoryState {
  return { s: clampS(w[g - 1]), d: initD(g, w) };
}

function nextD(d: number, g: Rating, w = DEFAULT_W) {
  const delta = -w[6] * (g - 3);
  const damped = d + delta * (10 - d) / 9;            // linear damping
  return clampD(w[7] * initD(4, w) + (1 - w[7]) * damped); // mean reversion
}

/** New memory state after a review `elapsedDays` after the previous one. */
export function review(state: MemoryState, g: Rating, elapsedDays: number, w = DEFAULT_W): MemoryState {
  const { s, d } = state;
  let ns: number;
  if (elapsedDays < 1) {
    // same-day review (short-term)
    ns = s * Math.exp(w[17] * (g - 3 + w[18]));
  } else {
    const r = retrievability(elapsedDays, s);
    if (g === 1) {
      const forget = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r));
      ns = Math.min(forget, s);
    } else {
      const hard = g === 2 ? w[15] : 1;
      const easy = g === 4 ? w[16] : 1;
      ns = s * (Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * hard * easy + 1);
    }
  }
  return { s: clampS(ns), d: nextD(d, g, w) };
}
