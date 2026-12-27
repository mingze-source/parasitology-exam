import React from 'react';
import { splitLatin } from '../lib/latin';

/** Text with only the Latin species names in italics; units, stains and English terms stay upright. */
export function LatinText({ text }: { text: string }) {
  return <>{splitLatin(text).map((p, i) => (p.latin ? <i key={i}>{p.text}</i> : <React.Fragment key={i}>{p.text}</React.Fragment>))}</>;
}
