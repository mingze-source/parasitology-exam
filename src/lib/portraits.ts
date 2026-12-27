// The drawing of each of the 84 parasites and vectors. Drawn by scripts/draw/species.js.
import data from './portraits.json';
import { findPortrait } from './portraitClass';

export interface Portrait { id: string; /** page in the learning zone; '' when there is none */ species: string; zh: string; /** what the drawing shows */ cap: string }
export const PORTRAITS = data as Portrait[];

const files = import.meta.glob('../assets/species/*.webp', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>;
export const portraitSrc = (id: string) => files[`../assets/species/${id}.webp`];

export const portraitsOf = (species: string) => PORTRAITS.filter(t => t.species === species);
export const portraitOfClass = (c: { key: string; species: string | null }) => findPortrait(PORTRAITS, c);
