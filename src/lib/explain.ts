// content/learn/explain.json: for each parasite a fixed list of features, and for each photo
// which of them can be seen and where (circles as fractions of the image; r is a fraction of its width).
import { useCallback, useEffect, useState } from 'react';
import { getContent } from '../learn/api';
import { lookup } from '../catalog';

export interface Feature { key: string; label: string; text: string }
export interface FeatureSheet { groups: { name: string; items: Feature[] }[]; mix: string }
export type Circle = [x: number, y: number, r: number];
export interface ExplainData {
  features: Record<string, FeatureSheet>;
  /** `seen` maps a feature key to its circles; an empty list means it shows in the picture as a whole. */
  photos: Record<string, { note: string; seen: Record<string, Circle[]> }>;
}
export interface Mark { n: number; label: string; circles: Circle[] }
export interface PhotoExplain {
  sheet: FeatureSheet;
  /** Missing when nobody has checked this photo against the list yet. */
  note?: string;
  seen?: Record<string, Circle[]>;
  /** Numbered circles, in the order of the list. */
  marks: Mark[];
  number: Record<string, number>;
}

export function explainPhoto(data: ExplainData, id: string, zh: string): PhotoExplain | null {
  const sheet = data.features[zh];
  if (!sheet) return null;
  const photo = data.photos[id];
  const marks: Mark[] = [];
  const number: Record<string, number> = {};
  for (const f of sheet.groups.flatMap(g => g.items)) {
    const circles = photo?.seen[f.key];
    if (!circles?.length) continue;
    number[f.key] = marks.length + 1;
    marks.push({ n: marks.length + 1, label: f.label, circles });
  }
  return { sheet, note: photo?.note, seen: photo?.seen, marks, number };
}

function useExplainData() {
  const [data, setData] = useState<ExplainData | null>(null);
  useEffect(() => {
    let alive = true;
    getContent<ExplainData>('explain.json').then(d => alive && setData(d)).catch(e => console.error('解析載入失敗', e));
    return () => { alive = false; };
  }, []);
  return data;
}

/** Finds the explanation of a photo by its address; null while loading or when there is none. */
export function useExplain() {
  const data = useExplainData();
  return useCallback((imageUrl: string): PhotoExplain | null => {
    const photo = lookup(imageUrl);
    return data && photo ? explainPhoto(data, photo.id, photo.zh) : null;
  }, [data]);
}

/** What the photo shows as plain lines, for the PDF export. */
export function explainText(ex: PhotoExplain | null): string {
  const seen = ex?.seen ? ex.sheet.groups.flatMap(g => g.items).filter(f => ex.seen![f.key]) : [];
  return [ex?.note, ...seen.map(f => `• ${f.label}： ${f.text}`)].filter(Boolean).join('\n');
}
