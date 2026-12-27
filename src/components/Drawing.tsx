// A chapter's pencil drawing on tinted paper.
import React from 'react';
import { drawn, FIGURES } from '../lab/art';

export default function Drawing({ unit, className = '', title }: { unit: string; className?: string; title?: string }) {
  const src = drawn(unit);
  return src ? <span className={`plate ${className}`} data-tone={FIGURES[unit]?.tone ?? 'teal'} data-unit={unit} title={title}><img src={src} alt="" loading="lazy" draggable={false} /></span> : null;
}
