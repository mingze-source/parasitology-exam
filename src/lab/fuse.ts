// Outlines for two round images that flow together like drops: apart, joined by a neck, then one circle.
export interface Round { x: number; y: number; r: number; flat: number; tilt: number }

const RAYS = 200;
/** Distance to an eyepiece's edge; it is seen at an angle, so its circle is pressed flat along one axis */
const edge = (c: Round, x: number, y: number) => { const u = Math.cos(c.tilt), v = Math.sin(c.tilt), dx = x - c.x, dy = y - c.y; return Math.hypot(dx * u + dy * v, (dy * u - dx * v) / c.flat) - c.r; };
const blend = (a: number, b: number, k: number) => { if (k < 0.01) return Math.min(a, b); const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Walk outwards from (x, y) and join up the places where f reaches `level` */
function trace(f: (x: number, y: number) => number, x: number, y: number, level: number, step: number) {
  let d = '';
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); let t = 0;
    for (let n = 0; n < 40; n++) { const gap = level - f(x + u * t, y + v * t); if (gap < 0.05) break; t += Math.min(gap * 0.85, step); }
    d += `${i ? 'L' : 'M'}${(x + u * t).toFixed(1)} ${(y + v * t).toFixed(1)}`;
  }
  return d + 'Z';
}
export const ring = (c: Round, level: number) => trace((x, y) => edge(c, x, y), c.x, c.y, level, c.r);
export function fused(a: Round, b: Round, pull: number, level: number) {
  const f = (x: number, y: number) => blend(edge(a, x, y), edge(b, x, y), pull), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (f(mx, my) < level - a.r * 0.02) return trace(f, mx, my, level, a.r * 0.5);
  return trace(f, a.x, a.y, level, a.r * 0.5) + trace(f, b.x, b.y, level, a.r * 0.5);
}
