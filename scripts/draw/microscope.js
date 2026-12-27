// A teaching microscope, built up the way one constructs it on paper: a few boxes and cylinders in
// parallel projection, then drawn over in pencil. x to the right, y towards the student, z up.
const INK = '#2C3145', BODY = '#C4D3DC', BODY_D = '#7A93AA', DARK = '#3A4058', DARK_D = '#1D2032', STEEL = '#B4C0C8', STEEL_D = '#5C6D80';
const PH = .40, CP = Math.cos(PH), SP = Math.sin(PH);
const V = { add: (a, b, k = 1) => a.map((q, i) => q + b[i] * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: a => { const l = Math.hypot(...a); return a.map(q => q / l); } };
const AIM = V.unit([0, .84, .56]);                           // where the eyepieces look
const EYE_AT = s => V.add([s * 33, 74, 474], AIM, 101);      // centre of an eyepiece's front

function hull(P) { P = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = Q => { const h = []; for (const p of Q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half([...P].reverse())]; }
/** Even out the points of a hull so that the hand's wobble has something to hold on to */
const dense = P => P.flatMap((a, i) => seg(a, P[(i + 1) % P.length]));

/** Drawing tools for one object standing at (X, Y) on the bench, turned by th */
function kit(p, X, Y, K, TH) {
  const CT = Math.cos(TH), ST = Math.sin(TH), VIEW = [ST * CP, CT * CP, SP];
  const pr = ([x, y, z]) => [X + K * (x * CT - y * ST), Y + K * (-z * CP + (x * ST + y * CT) * SP)];
  const circle = (c, n, r, a0 = 0, a1 = Math.PI * 2, m = 56) => { const h = Math.abs(n[2]) > .9 ? [1, 0, 0] : [0, 0, 1], a = V.unit(V.cross(n, h)), b = V.cross(n, a); return Array.from({ length: m + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / m; return pr(V.add(V.add(c, a, Math.cos(t) * r), b, Math.sin(t) * r)); }); };
  const disc = (c, n, r) => make(circle(c, n, r).slice(0, -1), true, .5);
  const shape = (P, r = 2) => poly(P.map(pr), r, .8), hullShape = P => make(dense(hull(P)), true, .8);
  const stroke = (...P) => P.length === 2 ? ln(pr(P[0]), pr(P[1])) : spline(P.map(pr), false, .5);
  const M = { body: [BODY, { shade: BODY_D, wash: .1, from: .4 }], dark: [DARK, { shade: DARK_D, wash: .74, from: .12, tooth: .4 }], steel: [STEEL, { shade: STEEL_D, wash: .12, from: .35 }] };
  // light comes from the upper left
  function cyl(c, n, r0, r1, len, mat, o = {}) {
    const e = V.add(c, n, len), A = circle(c, n, r0).slice(0, -1), B = circle(e, n, r1).slice(0, -1), [col, m] = M[mat] || mat, a = pr(c), b = pr(e), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ax = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let px = [-ax[1], ax[0]]; if (px[0] * .8 + px[1] * .6 < 0) px = px.map(q => -q);
    const R = Math.max(r0, r1) * K, press = (u, v, x, y) => { const s = ((x - a[0]) * px[0] + (y - a[1]) * px[1]) / R; return clamp(.1 + (o.deep ?? .85) * Math.abs(s + .28) ** 1.5 * (s > -.28 ? .85 : 1.3) + (o.add ?? 0)); };
    const s = hullShape([...A, ...B]); p.both(s, col, { ...m, press, dir: Math.atan2(ax[1], ax[0]) + (o.along ?? .16) }, o.w ?? 2);
    const face = V.dot(n, VIEW) > 0 ? [e, r1] : [c, r0]; if (!o.open) p.both(disc(face[0], n, face[1]), col, { ...m, press: o.cap || ((u, v) => .12 + .3 * u + .2 * v), dir: .5 }, (o.w ?? 2) * .8); return s;
  }
  function box3(x0, x1, y0, y1, z0, z1, mat, r = 3, o = {}) {
    const [col, m] = M[mat]; const sx = ST > 0 ? x1 : x0;
    p.both(shape([[sx, y0, z0], [sx, y1, z0], [sx, y1, z1], [sx, y0, z1]], r), col, { ...m, press: o.side || ((u, v) => .55 + .35 * v), dir: -1.2 }, 2);
    p.both(shape([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], r), col, { ...m, press: o.front || ((u, v) => .22 + .3 * v), dir: -.9 }, 2);
    p.both(shape([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], r), col, { ...m, press: o.top || ((u, v) => .06 + .15 * u), dir: .25 }, 2);
  }
  const up = [0, 0, 1], down = [0, 0, -1];
  return { pr, circle, disc, shape, hullShape, stroke, M, cyl, box3, up, down, VIEW, ST, K };
}

function microscope(p, X, Y, K = 1.42, TH = .62) {
  const { pr, circle, disc, shape, hullShape, stroke, M, cyl, box3, up, down, VIEW, ST } = kit(p, X, Y, K, TH);
  // ---- foot: a long rounded slab, wider at the back, with a sloping top ----
  const base = z => { const P = [[-66, -120], [66, -120], [70, -40], [56, 96], [30, 118], [-30, 118], [-56, 96], [-70, -40]], c = spline(P, true, 0, 9).runs[0]; return c.map(([x, y]) => [x, y, z - (y > 30 && z > 10 ? (y - 30) * .14 : 0)]); };
  const shadow = base(0).map(([x, y]) => pr([x * 1.1 + 40, y * 1.04 - 22, 0])); p.tone(make(shadow, true), '#5F7299', { wash: .22, press: (u, v) => .85 - .35 * u, dir: .12 });
  for (const [x, y] of [[-46, 84], [46, 84], [-56, -90]]) cyl([x, y, 0], up, 13, 13, 8, 'dark', { open: 1 });
  p.both(hullShape([...base(6), ...base(44)].map(pr)), ...M.body.slice(0, 1), { ...M.body[1], press: (u, v) => .16 + .5 * v ** 1.6 + .5 * Math.max(0, u - .55), dir: -1.15 }, 2.4);
  p.both(make(base(44).map(pr), true, .6), BODY, { ...M.body[1], press: (u, v) => .02 + .18 * u, dir: .3 }, 1.7);
  p.line(stroke([-62, 70, 17], [-50, 101, 15], [-28, 121, 14], [28, 121, 14], [50, 101, 15], [62, 60, 17]), 1.3, BODY_D);
  cyl([-34, 88, 34], V.unit([0, .5, .9]), 10, 9, 8, 'dark', { w: 1.6 }); p.light(stroke([-34, 92, 43], [-34, 100, 41]), 2, .8);   // brightness
  p.both(shape([[20, 104, 34], [38, 98, 34], [38, 92, 36], [20, 97, 36]], 2), '#4FA07A', { wash: .7 }, 1.4);                          // power light

  // ---- limb: an upright with an overhanging arm ----
  const hw = 36, prof = [[-114, 42], [-52, 42], [-58, 120], [-58, 300], [-42, 332], [-20, 340], [-20, 408], [-88, 408], [-112, 386]];
  const nr = ST > 0 ? 1 : -1, xs = nr * hw, sideFace = poly(prof.map(([y, z]) => pr([xs, y, z])), [6, 4, 40, 40, 26, 2, 2, 34, 34], .9);
  p.both(shape([[-hw, -56, 42], [hw, -56, 42], [hw, -58, 318], [-hw, -58, 318]], 3), BODY, { ...M.body[1], press: (u, v) => .5 * (1 - v) ** 2 + .16 + .3 * u, dir: -1.3 }, 2.2);
  p.both(sideFace, BODY, { ...M.body[1], press: (u, v) => .22 + .3 * u + .22 * v, dir: -1.2 }, 2.4);
  p.line(poly([[-102, 170], [-70, 170], [-70, 372], [-94, 384]].map(([y, z]) => pr([xs, y, z])), [4, 10, 10, 18]), 1.3, BODY_D);
  p.both(poly([[-100, 200], [-72, 200], [-72, 212], [-100, 212]].map(([y, z]) => pr([xs, y, z])), 2), '#2F8F96', { wash: .7, tooth: .4 }, 1.2);
  // focus knobs: coarse and fine
  const kn = a => [nr * (hw + a), -84, 98], ax = [nr, 0, 0]; cyl(kn(0), ax, 21, 21, 10, 'steel'); cyl(kn(9), ax, 38, 38, 26, 'dark', { cap: (u, v) => .3 + .4 * v }); cyl(kn(35), ax, 23, 23, 20, 'dark', { cap: (u, v) => .2 + .4 * v });
  for (let i = 0; i < 44; i++) { const a = i * .143, d = [0, Math.cos(a), Math.sin(a)]; if (V.dot(d, VIEW) > .06) { p.light(stroke(V.add(kn(12), d, 38.3), V.add(kn(32), d, 38.3)), 1.1, .5); if (i % 2) p.light(stroke(V.add(kn(38), d, 23.3), V.add(kn(53), d, 23.3)), 1, .45); } }
  p.light(make(circle(kn(35.4), ax, 33, 2.4, 4.2), false, .2), 1.8, .5);
  // light from the lamp
  cyl([0, 28, 42], up, 36, 31, 16, 'dark'); p.both(disc([0, 28, 58], up, 25), '#F7D65A', { wash: .55, shade: '#E59A2B', press: (u, v) => .15 + .6 * u }, 1.6);
  p.tone(hullShape([...circle([0, 28, 60], up, 22), ...circle([0, 28, 122], up, 15)]), '#F4CB46', { wash: .3, press: (u, v) => .2 + .6 * v, tooth: .5, dir: 1.4 }); p.light(make(circle([0, 28, 58.5], up, 17, 3.4, 4.8), false, .3), 2.6, .95);
  // condenser below the stage
  cyl([0, 28, 122], up, 20, 20, 16, 'steel'); cyl([0, 28, 136], up, 31, 35, 26, 'dark', { open: 1 }); for (let i = 0; i < 12; i++) { const a = 2.0 + i * .2, c = [Math.cos(a) * 34, 28 + Math.sin(a) * 34]; if (V.dot([Math.cos(a), Math.sin(a), 0], VIEW) > .1) p.light(stroke([c[0], c[1], 143], [c[0], c[1], 156]), 1.2, .45); }
  p.line(stroke([-16, 54, 146], [-26, 82, 141]), 4, DARK_D); cyl([-26, 82, 141], V.unit([-.3, 1, -.1]), 5, 5, 7, 'dark', { w: 1.4 });
  // ---- stage ----
  // coaxial drive under the right-hand corner
  cyl([70, 62, 166], down, 6, 6, 30, 'steel', { open: 1 }); cyl([70, 62, 140], down, 14, 14, 22, 'dark', { open: 1 }); cyl([70, 62, 118], down, 10, 10, 26, 'dark', { open: 1 });
  box3(-96, 96, -44, 96, 164, 177, 'dark', 4, { top: (u, v) => .1 + .35 * u, front: () => .7, side: () => .95 });
  p.light(stroke([-93, 95, 177.5], [92, 95, 177.5]), 1.6, .6);
  p.both(shape([[-34, -30, 178], [44, -30, 178], [44, -20, 178], [-34, -20, 178]], 2), STEEL, { ...M.steel[1], press: () => .3 }, 1.4);
  // the slide, its label, a stained smear, and the spring arm
  p.both(shape([[-56, 14, 178], [44, 14, 178], [44, 44, 178], [-56, 44, 178]], 1), '#D8EEF0', { wash: .35, press: () => .1 }, 1.5);
  p.clear(shape([[-56, 14, 178], [-34, 14, 178], [-34, 44, 178], [-56, 44, 178]], 1), '#FCF7E4'); p.line(shape([[-56, 14, 178], [-34, 14, 178], [-34, 44, 178], [-56, 44, 178]], 1), 1.2); for (const x of [-51, -46, -41]) p.line(stroke([x, 19, 178], [x, 39, 178]), .9, '#5B6C8F');
  p.tone(spline([[-18, 29], [-6, 20], [16, 21], [30, 28], [16, 38], [-6, 38]].map(([x, y]) => pr([x, y, 178])), true, .8), '#CF5A92', { wash: .55, shade: '#7E3C97', from: .35, tooth: .5 });
  p.line(stroke([52, -14, 179], [62, 14, 179], [54, 40, 179], [43, 46, 179]), 3, STEEL_D);
  // ---- turret and objectives (rings: red 4x, yellow 10x, blue 40x) ----
  const T = [0, 14, 336], tilt = V.unit([0, -.2, -1]);
  const obj = (c, n, len, r, ring, says) => { /* seen from above, so the lower parts go in first */ cyl(V.add(c, n, len * .8), n, r * .5, r * .4, len * .2, 'dark', { w: 1.5 }); cyl(V.add(c, n, len * .57), n, r, r * .55, len * .25, 'steel', { open: 1 }); cyl(c, n, r, r, len * .58, 'steel', { open: 1, along: .1 });
    cyl(V.add(c, n, len * .3), n, r + .8, r + .8, len * .11, [ring, { wash: .75, shade: DARK, from: .75, tooth: .4 }], { open: 1, w: 1.4 }); const d = V.unit(V.add(VIEW, n, -V.dot(VIEW, n))), e = V.unit(V.cross(n, d)), side = pr(e)[0] > pr([0, 0, 0])[0] ? 1 : -1;
    if (says) p.decal(r * 2 * K, len * .15 * K, f => f.text(says, r * K, len * .15 * K * .72, r * .46, '#2C3145'), (u, v) => { const t = (u * 2 - 1) * side; return pr(V.add(V.add(V.add(c, n, len * (.42 + .15 * v)), d, Math.cos(t) * r), e, Math.sin(t) * r)); }, 12); };
  obj([26, -8, 328], V.unit([.5, -.35, -.85]), 78, 13, '#5FA15A'); obj([-30, 6, 326], V.unit([-.62, -.1, -.85]), 74, 14, '#D8483C');
  obj([30, 26, 326], V.unit([.62, .25, -.8]), 92, 14, '#3F78C8', '40×/0.65'); obj([0, 28, 322], down, 118, 16, '#F0BC30', '10×/0.25');
  cyl(V.add(T, tilt, -8), tilt, 50, 53, 24, 'dark', { deep: .7 }); for (let i = 0; i < 30; i++) { const a = i * .21, n = V.unit(V.cross(tilt, [1, 0, 0])), q = V.cross(tilt, n), d = V.add(n.map(k => k * Math.cos(a)), q, Math.sin(a)); if (V.dot(d, VIEW) > .12) p.light(stroke(V.add(V.add(T, d, 52.5), tilt, 1), V.add(V.add(T, d, 53), tilt, 12)), 1.3, .5); }
  // the overhanging arm covers the top of the turret
  const F = 70, arm = poly([[-46, 334], [F - 8, 346], [F, 354], [F, 396], [F - 10, 408], [-46, 408]].map(([y, z]) => pr([xs, y, z])), [1, 6, 6, 8, 8, 1], .6);
  p.clear(arm); p.tone(arm, BODY, { ...M.body[1], press: (u, v) => .26 + .3 * v, dir: -1.2 }); p.line(stroke([xs, -50, 333], [xs, F - 8, 346]), 2.2); p.line(stroke([xs, -88, 408], [xs, F - 8, 408]), 2);
  p.both(shape([[-hw, F, 348], [hw, F, 348], [hw, F, 402], [-hw, F, 402]], 6), BODY, { ...M.body[1], press: (u, v) => .08 + .3 * v, dir: -.9 }, 2.2);
  p.both(shape([[-hw, -92, 408], [hw, -92, 408], [hw, F - 4, 407], [-hw, F - 4, 407]], 6), BODY, { ...M.body[1], press: () => .05, dir: .3 }, 1.8);
  p.line(shape([[-24, F + .5, 364], [18, F + .5, 364], [18, F + .5, 384], [-24, F + .5, 384]], 3), 1.2, BODY_D); { p.decal(60, 29, f => { f.text('PARASITOLOGY', 30, 12.5, 6.4, '#3C4C6E'); f.text('雙眼顯微鏡 No.11', 30, 23, 6, '#3C4C6E'); }, (u, v) => pr([-24 + 42 * u, F + .5, 384 - 20 * v])); } p.light(stroke([-30, F, 397], [28, F, 397]), 2, .8);
  // ---- head ----
  cyl([0, 0, 406], up, 42, 42, 12, 'dark', { open: 1, deep: .6 });
  const lower = [[-44, -44, 418], [44, -44, 418], [46, 40, 418], [-46, 40, 418]], upper = [[-40, -34, 462], [40, -34, 462], [52, 40, 500], [-52, 40, 500], [-56, 62, 440], [56, 62, 440]];
  p.both(hullShape([...lower, ...upper].map(pr)), BODY, { ...M.body[1], press: (u, v) => .12 + .32 * v + .28 * Math.abs(u - .4), dir: -1.1 }, 2.4);
  p.line(stroke([-46, 41, 424], [0, 52, 426], [46, 41, 424]), 1.3, BODY_D);
  // prism houses, hinge, tubes. The far one first
  const order = ST > 0 ? [-1, 1] : [1, -1], house = s => V.add([s * 33, 74, 474], AIM, -44);
  for (const s of order) cyl(house(s), AIM, 43, 41, 34, 'body', { cap: (u, v) => .08 + .42 * v, w: 2.3 });
  const H = V.add([0, 74, 458], AIM, -10); cyl(H, AIM, 13, 13, 6, 'dark', { w: 1.8 }); p.both(disc(V.add(H, AIM, 6.4), AIM, 8), STEEL, { ...M.steel[1] }, 1.3);
  for (const s of order) {
    const c = V.add([s * 33, 74, 474], AIM, -10), at = t => V.add(c, AIM, t);
    cyl(at(0), AIM, 25, 25, 40, 'steel', { open: 1 }); cyl(at(32), AIM, 27.5, 27.5, 9, 'dark', { open: 1, w: 1.7 });
    const n = V.unit(V.cross(AIM, [1, 0, 0])), q = V.cross(AIM, n), ring = (r, a, t) => V.add(V.add(at(t), n, Math.cos(a) * r), q, Math.sin(a) * r);
    for (let i = 0; i < 32; i++) { const a = i * .197, d = V.add(n.map(k => k * Math.cos(a)), q, Math.sin(a)); if (V.dot(d, VIEW) > .1) p.light(stroke(ring(27.8, a, 33.5), ring(27.8, a, 39.5)), i % 4 ? 1 : 1.6, .7); }
    cyl(at(40), AIM, 25, 25, 44, 'dark', { open: 1, w: 2 }); p.light(stroke(ring(25, order === 1 ? 2.2 : 2.5, 46), ring(25, 2.5, 78)), 3.4, .42);
    p.text('10×', ...pr(ring(25.4, 1.35, 60)), 11, '#E9EDF0', { rot: nr * .5 });
    cyl(at(84), AIM, 27.5, 28.5, 24, 'dark', { w: 2.2, cap: (u, v) => .3 + .35 * v });          // rubber eyecup
    for (const t of [90, 97]) p.light(make(circle(at(t), AIM, 28, Math.PI * .2, Math.PI * 1.25, 40), false, .2), 1, .28);
    p.both(disc(at(107), AIM, 23), DARK_D, { shade: '#12141F', wash: .85, from: .1, tooth: .35, press: (u, v) => 1 - .5 * v }, 1.5);
    p.both(disc(at(103), AIM, 16.5), '#33617C', { shade: '#14233A', from: .3, wash: .7, tooth: .4, press: (u, v) => 1.05 - .8 * v }, 1.5);
    p.light(make(circle(at(108.4), AIM, 25.6, 3.3, 5.0), false, .2), 2, .5); p.light(make(circle(at(103), AIM, 11.5, .7, 1.7), false, .2), 2, .5, '#A9DADB');
  }
  return [-1, 1].map(s => { const c = pr(EYE_AT(s)), e = circle(EYE_AT(s), AIM, 28.5); let a = 0, b = 1e9, w = 0; for (const [x, y] of e) { const d = Math.hypot(x - c[0], y - c[1]); if (d > a) { a = d; w = Math.atan2(y - c[1], x - c[0]); } b = Math.min(b, d); } return { x: c[0], y: c[1], a, b, tilt: w }; });
}
