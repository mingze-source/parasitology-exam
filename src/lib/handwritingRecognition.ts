// Handwriting recognition via Google's handwriting input engine (the same
// stroke-based recogniser used by Google handwriting keyboards).
// It works on stroke data (pen trajectories), not images, which makes it
// accurate for both Traditional Chinese and Latin scientific names.

import { fetchWithAuth } from '../learn/api';

/** One pen stroke: [xs, ys, timestamps(ms)] */
export type Stroke = [number[], number[], number[]];

export interface HandwritingInk {
  width: number;
  height: number;
  strokes: Stroke[];
}

export type RecognitionLanguage = 'en' | 'zh_TW';

const INPUT_TOOLS_URL =
  'https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8';

function buildBody(ink: HandwritingInk, language: RecognitionLanguage) {
  return JSON.stringify({
    options: 'enable_pre_space',
    requests: [
      {
        writing_guide: {
          writing_area_width: Math.round(ink.width),
          writing_area_height: Math.round(ink.height),
        },
        ink: ink.strokes,
        language,
      },
    ],
  });
}

function parseCandidates(data: any): string[] {
  // Expected shape: ["SUCCESS", [[ "<id>", ["cand1", "cand2", ...], [], {...} ]]]
  if (!Array.isArray(data) || data[0] !== 'SUCCESS') {
    throw new Error('Handwriting engine returned an error.');
  }
  const candidates = data?.[1]?.[0]?.[1];
  return Array.isArray(candidates) ? candidates.filter((c: any) => typeof c === 'string') : [];
}

async function recognizeDirect(ink: HandwritingInk, language: RecognitionLanguage): Promise<string[]> {
  const res = await fetch(INPUT_TOOLS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: buildBody(ink, language),
  });
  if (!res.ok) throw new Error(`Handwriting engine HTTP ${res.status}`);
  return parseCandidates(await res.json());
}

async function recognizeViaProxy(ink: HandwritingInk, language: RecognitionLanguage): Promise<string[]> {
  const res = await fetchWithAuth('/api/recognize-handwriting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ink, language }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return Array.isArray(data.candidates) ? data.candidates : [];
}

/**
 * Recognise handwriting and return candidate strings, best first.
 * Calls the engine straight from the browser; if that fails (network/CORS),
 * falls back to our own server proxy at /api/recognize-handwriting.
 */
export async function recognizeHandwriting(
  ink: HandwritingInk,
  language: RecognitionLanguage
): Promise<string[]> {
  if (!ink.strokes.length) return [];
  try {
    return await recognizeDirect(ink, language);
  } catch (directError: any) {
    console.warn(`[Handwriting] Direct recognition (${language}) failed, trying proxy:`, directError);
    try {
      return await recognizeViaProxy(ink, language);
    } catch (proxyError: any) {
      throw new Error(`直連：${directError?.message || directError}；轉送：${proxyError?.message || proxyError}`);
    }
  }
}
