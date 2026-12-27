/** 36–45, or just 20 when both ends are the same */
export const range = ([from, to]: [number, number]) => (from === to ? `${from}` : `${from}–${to}`);
