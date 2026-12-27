// Shapes of the learning-zone content served by /api/learn (built by scripts/learn-content).

export interface Run { t: string; b?: 1; i?: 1; k?: 'key' | 'warn' | 'note' | 'ok' }

export interface FigureSource { text: string; keys: string[]; drawn: boolean }
export interface Tile { label: string; file: string; w: number; h: number }

export type Block =
  | { type: 'p' | 'li' | 'h3'; runs: Run[] }
  | { type: 'table'; header: boolean; rows: (Run[] | null)[][] }
  | { type: 'callout'; tone: 'info' | 'warn'; title: Run[] | null; blocks: Block[]; card?: boolean }
  | { type: 'figure'; id?: string; file: string | null; caption?: string; source?: FigureSource; page?: number; w?: number; h?: number; tiles?: Tile[]; vector?: boolean }
  | Drawing
  | { type: 'drawings'; title: string; items: { pic: string; w: number; h: number; name: string; text: string }[] };

/** A labelled picture from scripts/draw/morph.js. Labels and notes are [x, y, text], measured from the centre of the picture. */
export interface Drawing {
  type: 'drawing'; pic: string; title: string; w: number; h: number; bar: [number, string] | null;
  labels: [number, number, string][]; notes: [number, number, string][];
}

export interface SectionRef { vol: string; volTitle: string; num: string; title: string; chapter: string; page?: number }

/** Pictures for one chain of life-cycle steps; steps[i] belongs to chains[n][i]. Pictures come from scripts/draw/life.js. */
export interface LifeScene { loop: boolean; steps: { zone: 'h' | 'w' | 's' | 'v' | 'a'; pic: string; stage?: string; mark?: 'i' | 'd' | 'p' }[] }

export type TabId = 'overview' | 'morph' | 'lifecycle' | 'clinical' | 'diagnosis';

export interface Part { title: string; tab: TabId; blocks: Block[]; ref: SectionRef; shared: boolean; star?: boolean }

/** x, y are fractions of the photo; r is how far from the point a quiz click still counts. */
export interface Hotspot { x: number; y: number; r?: number; label: string; note?: string }

export interface LifeNode { id: string; zone: string; label: string; flags: string[]; text: string; only?: string[] }
export interface InteractiveLifeCycle {
  title: string; ref: { vol: string; num: string };
  zones: { id: string; label: string }[]; nodes: LifeNode[]; edges: [string, string][]; notes: string[];
}

export interface SpeciesDoc {
  id: string; zh: string; latin: string; aliases: string[]; group: string; family: string; unit: string;
  refs: SectionRef[]; quick: Record<string, string>; tags: Record<string, string[]>; similar: string[]; star: boolean;
  parts: Part[]; stars: { runs: Run[]; part: string }[];
  lifecycle: { figure: string | null; caption: string | null; source: FigureSource | null; chains: string[][]; chainLabels?: string[]; scenes?: LifeScene[]; interactive: InteractiveLifeCycle | null };
  malaria: { column: string } | null;
  hotspots: Record<string, Hotspot[]>;
}

export interface SpeciesSummary {
  id: string; zh: string; latin: string; aliases: string[]; group: string; family: string; unit: string;
  tags: Record<string, string[]>; similar: string[]; star: boolean; thumb: string | null; stages: string[];
  photos: number; figures: number; refs: SectionRef[]; questions: number; cards: number;
}

/** One line of a chapter's 本章重點; page is the page it is condensed from, e.g. "t/t-intro". */
export interface KeyPoint { label: string; page: string; runs: Run[] }

export interface Unit { id: string; title: string; week: string | null; term: 'mid' | 'final'; slides: string[]; labSlides: string[]; species: string[]; topics: string[]; points?: KeyPoint[] }

export interface SourceInfo { label: string; full: string; url: string; license: string }

export interface LearnIndex {
  version: string; groups: string[]; units: Unit[]; species: SpeciesSummary[];
  topics: { id: string; title: string; unit: string; refs: SectionRef[] }[];
  sources: Record<string, SourceInfo>; volumes: Record<string, string>;
  counts: { species: number; figures: number; questions: number; cards: number };
}

export interface TopicDoc { id: string; title: string; unit: string; parts: Part[] }

export interface WrittenQuestion {
  id: string; kind: 'national' | 'predicted'; label: string; source: string; seen: string; section: string;
  term?: 'mid' | 'final' | null; stem: string; options: { key: string; text: string; explain: string }[];
  answer: string[]; core: string; explain: string; note: string; species: string[]; related: string[];
  unit: string | null; context?: string; ref?: { vol: string; num: string };
  /** The exam board gave everyone the mark, so any choice is right */
  free?: boolean;
}

export interface Card {
  id: string; term: 'mid' | 'final'; section: string; front: string; back: Run[]; why: Run[]; star: boolean; species: string[];
}
export interface Variant { id: string; term: 'mid' | 'final'; section: string; text: string; species: string[] }

export interface EggSize { name: string; species: string; kind: 'egg' | 'cyst' | 'oocyst' | 'larva'; length: [number, number]; width: [number, number] | null; note: string; ref: { vol: string; num: string } }
export interface ConfusionPair { a: string; b: string; diff: string; aSpecies: string[]; bSpecies: string[]; ref: SectionRef }
export interface CompareData { eggs: EggSize[]; pairs: ConfusionPair[]; tips: { front: string; back: Run[]; why: Run[] }[] }

export const TAB_LABELS: Record<TabId, string> = {
  overview: '速覽', morph: '形態辨識', lifecycle: '生活史', clinical: '致病與臨床', diagnosis: '診斷與治療',
};

export const GROUP_ORDER = ['原蟲', '吸蟲', '絛蟲', '線蟲', '節肢動物'];
