// A coloured-pencil box for the canvas. Shapes are plotted by hand in scene.js and figures.js;
// this file only knows how a pencil behaves: tooth of the paper, pressure, hatching, a line that breathes.
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const setSeed = s => { seed = s; };
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x, k = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(hash(i + k * 57.3), hash(i + 1 + k * 57.3), u) * 2 - 1; };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgba = (h, a) => `rgba(${hex(h).join()},${a})`;

function grainTile(size, coarse, lo, hi) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), d = x.createImageData(size, size);
  const lat = (n, k) => { const g = new Float32Array(n * n).map(() => rnd()); return (px, py) => { const u = px / size * n, v = py / size * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (m, l) => g[(m % n) * n + (l % n)]; return mix(mix(q(j, i), q(j, i + 1), a), mix(q(j + 1, i), q(j + 1, i + 1), a), b); }; };
  const f1 = lat(Math.round(size / coarse)), f2 = lat(Math.round(size / (coarse * 2.6)));
  for (let y = 0; y < size; y++) for (let i = 0; i < size; i++) { const v = f1(i, y) * .62 + f2(i, y) * .28 + rnd() * .1; d.data[(y * size + i) * 4 + 3] = 255 * clamp((v - lo) / (hi - lo)); }
  x.putImageData(d, 0, 0); return c;
}

class Paper {
  constructor(w, h, scale, ox = 0, oy = 0, fine = 1, like) {
    this.c = document.createElement('canvas'); this.c.width = Math.round(w * scale); this.c.height = Math.round(h * scale);
    this.x = this.c.getContext('2d'); this.s = scale; this.ox = ox; this.oy = oy; this.fine = fine; this.k = 0;
    this.tooth = like ? like.tooth : grainTile(512, 2.1, .46, .8); this.toothLine = like ? like.toothLine : grainTile(512, 1.7, .52, .9);
    this.x.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
  }
  layer(b, pad = 8) {
    const s = this.s, x0 = Math.max(0, Math.floor((b.x0 - pad - this.ox) * s)), y0 = Math.max(0, Math.floor((b.y0 - pad - this.oy) * s)), x1 = Math.min(this.c.width, Math.ceil((b.x1 + pad - this.ox) * s)), y1 = Math.min(this.c.height, Math.ceil((b.y1 + pad - this.oy) * s));
    if (x1 <= x0 || y1 <= y0) return null;
    const c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0; const x = c.getContext('2d');
    x.setTransform(s, 0, 0, s, -this.ox * s - x0, -this.oy * s - y0); x.lineCap = 'round'; x.lineJoin = 'round'; return { c, x, x0, y0 };
  }
  bite(l, tile, amount) { const x = l.x; x.save(); x.setTransform(1, 0, 0, 1, -(l.x0 % 512), -(l.y0 % 512)); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = amount; x.fillStyle = x.createPattern(tile, 'repeat'); x.fillRect(0, 0, l.c.width + 512, l.c.height + 512); x.restore(); }
  lay(l, op = 'multiply') { const x = this.x; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = op; x.drawImage(l.c, l.x0, l.y0); x.restore(); }

  /** Rub the paper clean where a shape will stand */
  clear(p, col = '#FFFFFF') { const x = this.x; x.save(); x.fillStyle = col; x.fill(path2d(p)); x.restore(); }

  /**
   * Colour a shape in. col: the pencil; o.shade: a second, darker pencil; o.press(u,v): pressure 0..1 over the shape's box
   * (u to the right, v down); o.dir: hatching angle; o.wash: share of even ground tone.
   */
  tone(p, col, o = {}) {
    const b = box(p), l = this.layer(b); this.k++; if (!l) return; const x = l.x, f = this.fine, W = b.x1 - b.x0, H = b.y1 - b.y0;
    const slip = o.loose ?? 1; x.save(); x.translate(rr(-1, 1) * slip, rr(-1, 1) * slip); x.clip(path2d(p), 'evenodd');
    const press = o.press || ((u, v) => .45 + .35 * u + .2 * v);
    x.globalAlpha = 1; x.fillStyle = rgba(col, o.wash ?? .3); x.fillRect(b.x0 - 9, b.y0 - 9, W + 18, H + 18);
    const hatch = (color, ang, gap, wid, alpha, fn) => {
      const ca = Math.cos(ang), sa = Math.sin(ang), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, R = Math.hypot(W, H) / 2 + 6, step = Math.max(5, Math.min(18, R / 5)) / f;
      for (let t = -R; t < R; t += gap / f * rr(.55, 1.45)) {
        const bend = rr(-.03, .03), a0 = rr(.7, 1.15), w0 = wid / f * rr(.7, 1.3); let q = -R + rr(0, step);
        const at = r => { const tt = t + bend * r * r / R + noise1(r / 60, t) * .9 / f; return [cx + ca * r - sa * tt, cy + sa * r + ca * tt]; };
        let A = at(q);
        while (q < R) { const n = q + step, B = at(n), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, pr = fn((mx - b.x0) / W, (my - b.y0) / H, mx, my);
          if (pr > .02) { x.strokeStyle = rgba(color, clamp(alpha * a0 * (.35 + .75 * pr))); x.lineWidth = w0 * (.5 + .65 * pr); x.beginPath(); x.moveTo(...A); x.lineTo(...B); x.stroke(); } A = B; q = n; }
      }
    };
    const d = o.dir ?? -.95;
    hatch(col, d, o.gap ?? 3, 2.5, .5, press); hatch(col, d + .22, (o.gap ?? 3) * 1.5, 2.2, .4, (...a) => clamp(press(...a) * 1.25 - .3));
    if (o.shade) hatch(o.shade, d - .3, o.sgap ?? 3.1, 2.1, .52, (...a) => clamp((press(...a) - (o.from ?? .5)) / (1 - (o.from ?? .5))));
    if (o.glow) hatch(o.glow, d + .1, 4, 2.6, .4, (...a) => clamp(1 - press(...a) * 1.6));
    x.restore(); this.bite(l, this.tooth, o.tooth ?? .72); this.lay(l, o.op);
  }

  /** A pencil contour. It is heavier on the shadow side and lifts off where light falls */
  line(p, w = 2.4, col = '#2B2A33', o = {}) {
    const b = box(p), l = this.layer(b); this.k++; if (!l) return; const x = l.x, f = Math.sqrt(this.fine), k = this.k, pts = flat(p, 3.2 / Math.min(this.fine, 2));
    for (const run of pts) for (let pass = 0; pass < (o.passes ?? 2); pass++) {
      const off = pass * rr(.5, 1.3) * (o.loose ?? 1) / f, dx = rr(-1, 1) * off, dy = rr(-1, 1) * off; let s = 0; const L = run.length;
      const a0 = pass ? Math.floor(rr(0, L * .35)) : 0, a1 = pass ? Math.floor(rr(L * .6, L)) : L;
      for (let i = a0 + 1; i < a1; i++) {
        const [ax, ay] = run[i - 1], [bx, by] = run[i], len = Math.hypot(bx - ax, by - ay); s += len; const nx = (by - ay) / (len || 1), ny = -(bx - ax) / (len || 1);
        const side = o.flat ? .5 : (nx * p.turn * .62 + ny * p.turn * .78) * .5 + .5, ends = p.closed ? 1 : clamp(Math.min(i, L - i) / Math.min(9, L * .3) + .25);
        const pr = clamp((.52 + .5 * side + .28 * noise1(s / 46, k + pass * 9) + .12 * noise1(s / 9, k)) * ends, .12, 1.25) * (pass ? .6 : 1);
        x.strokeStyle = rgba(col, clamp(.42 + .5 * pr)); x.lineWidth = w * (.38 + .8 * pr) / f; x.beginPath(); x.moveTo(ax + dx, ay + dy); x.lineTo(bx + dx, by + dy); x.stroke();
      }
    }
    this.bite(l, this.toothLine, o.tooth ?? .5); this.lay(l, o.op);
  }
  both(p, col, o = {}, w = 2.4, ink) { if (!o.keep) this.clear(p); this.tone(p, col, o); this.line(p, w, ink); }
  /** Opaque white pencil or gouache on top */
  light(p, w = 3, a = .9, col = '#FFFFFF') { const l = this.layer(box(p)); if (!l) return; const x = l.x; for (const run of flat(p, 3)) for (let i = 1; i < run.length; i++) { const e = clamp(Math.min(i, run.length - i) / 5 + .2); x.strokeStyle = rgba(col, a); x.lineWidth = w * e; x.beginPath(); x.moveTo(...run[i - 1]); x.lineTo(...run[i]); x.stroke(); } this.bite(l, this.toothLine, .35); this.lay(l, 'source-over'); }
  dab(p, col, a = .9) { const l = this.layer(box(p)); if (!l) return; l.x.fillStyle = rgba(col, a); l.x.fill(path2d(p), 'evenodd'); this.bite(l, this.toothLine, .3); this.lay(l, 'source-over'); }
  text(t, x, y, size, col = '#2B2A33', o = {}) { const l = this.layer({ x0: x - size * t.length, x1: x + size * t.length, y0: y - size * 1.3, y1: y + size * .6 }); if (!l) return; const c = l.x; c.translate(x, y); c.rotate(o.rot || 0); c.scale(o.sx || 1, 1); c.font = `${o.it ? 'italic ' : ''}${size}px Iansui`; c.textAlign = o.align || 'center'; c.fillStyle = rgba(col, .92); c.fillText(t, 0, 0); this.bite(l, this.toothLine, size < 12 ? .1 : .35); this.lay(l, 'source-over'); }

  /**
   * Write or draw on a surface in the scene. draw(sheet) works on a flat sheet of w by h; at(u, v) says where a point of the
   * sheet (0..1 across, 0..1 down) lies in this picture. The sheet may curve across its width, not down it.
   */
  decal(w, h, draw, at, strips = 1) {
    const f = new Paper(w, h, this.s * 1.6, 0, 0, this.fine, this), x = this.x, W = f.c.width, H = f.c.height; draw(f);
    for (let i = 0; i < strips; i++) {
      const u0 = i / strips, u1 = (i + 1) / strips, A = at(u0, 0), B = at(u1, 0), C = at(u0, 1), D = at(u1, 1), ux = [(B[0] - A[0]) / (u1 - u0) / W, (B[1] - A[1]) / (u1 - u0) / W], vy = [(C[0] - A[0]) / H, (C[1] - A[1]) / H], e = i < strips - 1 ? .6 / this.s : 0;
      x.save(); x.beginPath(); x.moveTo(...A); x.lineTo(B[0] + e, B[1]); x.lineTo(D[0] + e, D[1]); x.lineTo(...C); x.closePath(); x.clip();
      x.transform(ux[0], ux[1], vy[0], vy[1], A[0] - ux[0] * u0 * W, A[1] - ux[1] * u0 * W); x.imageSmoothingQuality = 'high'; x.drawImage(f.c, 0, 0); x.restore();
    }
  }
}

// ---- Shapes: lists of points; a hand never repeats a straight line exactly ----
let shapeNo = 0;
function make(pts, closed, amp = 1.1, freq = 70) { const k = ++shapeNo; let s = 0; const out = pts.map((q, i) => { if (i) s += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); return [q[0] + noise1(s / freq, k) * amp, q[1] + noise1(s / freq, k + .5) * amp]; });
  if (closed) { const n = out.length, m = Math.min(12, n >> 2), e = [out[n - 1][0] - out[0][0] - (pts[n - 1][0] - pts[0][0]), out[n - 1][1] - out[0][1] - (pts[n - 1][1] - pts[0][1])]; for (let i = 0; i < m; i++) { const t = (i + 1) / m; out[n - m + i][0] -= e[0] * t; out[n - m + i][1] -= e[1] * t; } }
  let a = 0; for (let i = 0; i < out.length; i++) { const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % out.length]; a += x0 * y1 - x1 * y0; } return { runs: [out], closed, turn: a >= 0 ? 1 : -1 }; }
const seg = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); return Array.from({ length: n }, (_, i) => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]); };
/** Polygon with rounded corners; r is one radius or one for each corner */
function poly(P, r = 0, amp) { const o = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], q = Array.isArray(r) ? r[i] : r, la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), t = Math.min(q, la / 2, lc / 2), p0 = [b[0] + (a[0] - b[0]) / la * t, b[1] + (a[1] - b[1]) / la * t], p1 = [b[0] + (c[0] - b[0]) / lc * t, b[1] + (c[1] - b[1]) / lc * t]; o.push([p0, b, p1, t]); }
  const pts = []; o.forEach(([p0, b, p1, t], i) => { if (t > .5) for (let k = 0; k < 8; k++) { const u = k / 8, v = 1 - u; pts.push([v * v * p0[0] + 2 * u * v * b[0] + u * u * p1[0], v * v * p0[1] + 2 * u * v * b[1] + u * u * p1[1]]); } pts.push(...seg(p1, o[(i + 1) % n][0])); }); return make(pts, true, amp ?? 1); }
const rect = (x, y, w, h, r = 3, amp) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r, amp);
function oval(cx, cy, rx, ry = rx, rot = 0, a0 = 0, a1 = Math.PI * 2, amp = .9) { const n = Math.max(16, Math.ceil((rx + ry) * Math.abs(a1 - a0) / 9)), full = Math.abs(a1 - a0) > 6.28, c = Math.cos(rot), s = Math.sin(rot); return make(Array.from({ length: full ? n : n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n, x = Math.cos(t) * rx, y = Math.sin(t) * ry; return [cx + x * c - y * s, cy + x * s + y * c]; }), full, Math.min(amp, rx / 14 + .2)); }
function spline(P, closed = false, amp = .8, step = 5) { const g = i => closed ? P[(i + P.length) % P.length] : P[clamp(i, 0, P.length - 1)], o = []; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), n = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, h = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - 3 * c[j] + d[j] - a[j]) * t ** 3); o.push([h(0), h(1)]); } } if (!closed) o.push(P[P.length - 1]); return make(o, closed, amp); }
const ln = (...P) => P.length === 2 ? make([...seg(P[0], P[1]), P[1]], false, .8) : spline(P);
/** A worm: centre line and a radius along it. Returns the outline and the axis */
function tube(P, rad, amp = .5, cut = false) { const c = spline(P, false, amp, 4).runs[0], n = c.length, nor = c.map((q, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), R = c.map((_, i) => rad(i / (n - 1))); if (!cut) R.forEach((r, i) => { const d = Math.min(i, n - 1 - i) * 4 + .6; if (d < r) R[i] = r * Math.sqrt(1 - (1 - d / r) ** 2); });
  const L = c.map((q, i) => [q[0] + nor[i][0] * R[i], q[1] + nor[i][1] * R[i]]), M = c.map((q, i) => [q[0] - nor[i][0] * R[i], q[1] - nor[i][1] * R[i]]); const o = make([...L, ...M.reverse()], true, .3); return Object.assign(o, { axis: c, nor, R }); }
const join = (...s) => ({ runs: s.flatMap(q => q.runs), closed: true, turn: s[0].turn });
function box(p) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of p.runs) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; }
function path2d(p) { const q = new Path2D(); for (const r of p.runs) { r.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); if (p.closed) q.closePath(); } return q; }
function flat(p, step) { return p.runs.map(r => { const src = p.closed ? [...r, r[0], r[1]] : r, o = [src[0]]; for (let i = 1; i < src.length; i++) { const a = src[i - 1], b = src[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) o.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); } return o; }); }
