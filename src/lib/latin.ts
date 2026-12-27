// Genus names that appear in the photo explanations (content/learn/explain.json).
const GENERA = [
  'Aedes', 'Anisakis', 'Argas', 'Batillaria', 'Biomphalaria', 'Bulinus', 'Chrysops', 'Cipangopaludina', 'Culicoides',
  'Cuterebra', 'Entamoeba', 'Fasciola', 'Haematopota', 'Haplorchis', 'Heterophyes', 'Ixodes', 'Lucilia', 'Lymnaea',
  'Metagonimus', 'Oestrus', 'Oncomelania', 'Ornithodoros', 'Parafossarulus', 'Phormia', 'Pseudoterranova', 'Rhodnius',
  'Semisulcospira', 'Taenia', 'Trombicula',
];
// A genus with or without its species, or an abbreviated name such as "M. ozzardi".
const NAME = new RegExp(`((?:${GENERA.join('|')})(?: [a-z]{4,})?|\\b[A-Z]\\. [a-z]{4,})`);

export function splitLatin(text: string): { text: string; latin: boolean }[] {
  return text.split(NAME).map((t, i) => ({ text: t, latin: i % 2 === 1 })).filter(p => p.text);
}
