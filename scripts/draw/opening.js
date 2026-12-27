// The opening shown while the site loads: living parasites, drawn frame by frame, seen through the eyepiece.
// Each strip holds BEATS frames side by side; the last one leads back to the first.
const BEATS = 8;
function strip(w, h, scale, draw) {
  const s = Math.round(w * scale), c = document.createElement('canvas'); c.width = s * BEATS; c.height = Math.round(h * scale); const x = c.getContext('2d');
  // the same seed for every frame, so the pencil strokes stay put and only the animal moves
  for (let i = 0; i < BEATS; i++) { setSeed(7); shapeNo = 0; const p = new Paper(w, h, scale, -w / 2, -h / 2); draw(p, i / BEATS * Math.PI * 2); x.drawImage(p.c, i * s, 0); }
  return { c };
}
const OPENING = {
  // Trypanosoma among red blood cells: the wave runs back from the flagellum, which leads
  trypanosome(p, f) {
    const at = x => 30 * (.45 + .55 * (x + 130) / 220) * Math.sin(x / 34 + f), P = Array.from({ length: 15 }, (_, i) => { const x = -130 + i * 15; return [x, at(x)]; });
    const w = tube(P, t => 17 * Math.sin(Math.PI * clamp(t * .93 + .06)) ** .75 + 1, 0), n = w.axis.length, from = Math.floor(n * .08);
    const edge = w.axis.map((q, i) => { const h = w.R[i] + 9 + 6 * Math.sin(q[0] / 13 + f * 2); return [q[0] - w.nor[i][0] * h, q[1] - w.nor[i][1] * h]; }).filter((_, i) => i >= from && (i - from) % 3 === 0);
    p.both(make([...edge, ...w.axis.slice(from).reverse()], true, 0), '#CBB6E0', { wash: .5, press: () => .25 }, 1.8, PLUM); p.both(w, '#9A7BC4', { shade: PLUM_D, wash: .45, press: (u, v) => .25 + .6 * v }, 3);
    p.line(spline([...edge, ...[104, 122, 140, 158].map(x => [x, at(x) * .8])], false, 0), 3, PLUM_D);
    const mid = w.axis[Math.floor(n * .48)], end = w.axis[Math.floor(n * .06)]; p.both(oval(...mid, 18, 12, .1, 0, 6.2832, 0), '#B13C72', { shade: '#701F55', wash: .6 }, 2); p.dab(oval(...end, 5, 5), '#8C1F58');
  },
  // Giardia, seen from its flat side: only the flagella beat
  giardia(p, f) {
    const whip = (k, ...P) => { for (const s of [-1, 1]) p.line(spline(P.map(([x, y], i) => { const a = 13 * (i / (P.length - 1)) ** 1.2 * Math.sin(f - i * 1.5 + k); return k > 2.5 ? [s * (x + a), y] : [s * x, y + a]; }), false, 0), 3, SEA_D); };
    whip(0, [40, -58], [80, -80], [118, -66], [152, -84]); whip(1.4, [52, 10], [94, 20], [122, 46], [154, 50]); whip(2.8, [20, 70], [46, 98], [50, 126], [70, 150]); whip(4, [4, 118], [12, 132], [8, 144], [15, 156]);
    p.both(spline([[0, -138], [44, -126], [74, -86], [78, -34], [58, 24], [30, 76], [8, 122], [0, 130], [-8, 122], [-30, 76], [-58, 24], [-78, -34], [-74, -86], [-44, -126]], true, 0), SEA, { shade: SEA_D, wash: .5, press: round(.08) }, 3.2);
    p.both(spline([[0, -112], [40, -100], [58, -62], [50, -22], [16, -4], [0, -14], [-16, -4], [-50, -22], [-58, -62], [-40, -100]], true, 0), '#CFE6DE', { shade: '#7FB2AC', wash: .5, press: round(0) }, 1.9, SEA_D);
    for (const s of [-1, 1]) { p.both(oval(s * 26, -58, 14, 21, s * -.18), '#EBC1CF', { shade: '#B4567F', wash: .55 }, 2.2, PLUM_D); p.dab(oval(s * 26, -57, 5.5, 7), '#7B2352'); p.line(spline([[s * 3, -34], [s * 5, 20], [s * 3, 80], [s, 120]], false, 0), 2, SEA_D); }
    p.line(spline([[-15, 44], [-3, 26], [14, 18]], false, 0), 6, PLUM);
  },
  // Sheathed microfilaria, lashing in one place
  microfilaria(p, f) {
    const P = Array.from({ length: 19 }, (_, i) => { const x = -140 + i * 15.5, a = x / 42 - f; return [x * .92 - 11 * Math.sin(2 * a), 44 * Math.sin(a) + 9 * Math.sin(x / 90 + f)]; });
    const c = tube(P, t => 14 * Math.sin(Math.PI * clamp(t * .96 + .02)) ** .3, 0); p.both(c, '#EFE4F6', { wash: .6, press: () => .1 }, 2, PLUM); const n0 = c.axis.length;
    const a = tube(c.axis.filter((_, i) => i % 9 === 0 && i > n0 * .07 && i < n0 * .92), t => 9 * (t > .8 ? 1 - (t - .8) * 3.6 : 1) * (t < .04 ? .8 : 1), 0); p.both(a, '#B79BD3', { shade: PLUM, wash: .5 }, 2.1, PLUM_D);
    const n = a.axis.length; for (let i = Math.floor(n * .06); i < n * .84; i += 2) { const s = rr(-.55, .55), q = a.axis[i], r = a.R[i]; if (Math.abs(i / n - .3) > .015 && Math.abs(i / n - .62) > .02) p.dab(oval(q[0] + a.nor[i][0] * r * s, q[1] + a.nor[i][1] * r * s, 3, 2.6, 0, 0, 6.2832, 0), PLUM_D, .85); }
  },
};
Object.assign(PICTURES, {
  'boot-trypanosome': () => strip(330, 130, 1.25, OPENING.trypanosome),
  'boot-giardia': () => strip(330, 340, .85, OPENING.giardia),
  'boot-microfilaria': () => strip(330, 170, 1.25, OPENING.microfilaria),
  'boot-cell'() { const p = new Paper(100, 100, 1.3, -50, -50); redCell(p, 0, 0, 44); return p; },
  // a cyst: the resting form, with four nuclei
  'boot-cyst'() { const p = new Paper(90, 110, 1.2, -45, -55); p.both(oval(0, 0, 32, 45), '#DCE9D8', { shade: '#8FB39A', wash: .55, press: round(0) }, 2.4, SEA_D); for (const [x, y] of [[-9, -20], [10, -17], [-7, -2], [11, 1]]) { p.both(oval(x, y, 6.5, 7), '#EBC1CF', { wash: .6 }, 1.5, PLUM_D); p.dab(oval(x, y, 2.4, 2.4), '#7B2352'); } p.line(spline([[-7, 14], [2, 24], [-3, 34]]), 2.4, PLUM); return p; },
  // pencil strokes on middle grey, laid over the colours of the page with background-blend-mode
  'boot-grain'() {
    const n = 220, m = 50, p = new Paper(n + m, n + m, 1); p.x.fillStyle = '#808080'; p.x.fillRect(-1, -1, n + m + 2, n + m + 2);
    for (const [col, k] of [['#565656', .3], ['#ABABAB', .25]]) p.tone(rect(-60, -60, n + m + 120, n + m + 120, 0), col, { wash: 0, tooth: .75, press: () => k, op: 'source-over' });
    // the margin fades into the opposite side, so the tile repeats without a seam
    const fade = (src, dx, dy) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n + m; x.drawImage(src, 0, 0); const t = document.createElement('canvas'), y = t.getContext('2d'); t.width = t.height = n + m; y.drawImage(src, -dx * n, -dy * n); const g = y.createLinearGradient(0, 0, dx * m, dy * m); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent'); y.globalCompositeOperation = 'destination-in'; y.fillStyle = g; y.fillRect(0, 0, n + m, n + m); x.drawImage(t, 0, 0); return c; };
    const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(fade(fade(p.c, 1, 0), 0, 1), 0, 0); return { c };
  },
});
for (const [id, zh, la] of [['trypanosome', '錐蟲', 'Trypanosoma'], ['giardia', '梨形鞭毛蟲', 'Giardia lamblia'], ['microfilaria', '微絲蟲', 'Microfilaria']])
  PICTURES['boot-word-' + id] = () => { const p = new Paper(260, 96, 1.6, -130, 0); p.text(zh, 0, 32, 30, '#F6E7CB', { al: 'center' }); p.text(la, 0, 57, 19, '#DDD2C4', { al: 'center', it: id !== 'microfilaria' }); p.text('載入中，正在對焦…', 0, 88, 18, '#DDD2C4', { al: 'center' }); return p; };
