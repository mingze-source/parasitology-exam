// Every picture on the site. Figures stay clear outside their outlines; the lab fills its sheet.
const white = p => { p.x.save(); p.x.setTransform(1, 0, 0, 1, 0, 0); p.x.fillStyle = '#FFFFFF'; p.x.fillRect(0, 0, p.c.width, p.c.height); p.x.restore(); return p; };
/** The same room after hours: the wall goes blue, the microscope lamp stays on */
function night(p) {
  const x = p.x, all = op => { x.globalCompositeOperation = op; }, [sx, sy] = LAB.scope; x.save();
  all('multiply'); x.fillStyle = '#3F4E78'; x.fillRect(-50, -50, LAB.w + 100, LAB.h + 100);
  const g = (cx, cy, r, stops, op) => { const q = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([t, c]) => q.addColorStop(t, c)); all(op); x.fillStyle = q; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
  g(sx - 8, sy - 100, 520, [[0, 'rgba(255,205,110,.62)'], [.25, 'rgba(255,190,100,.26)'], [1, 'rgba(255,180,90,0)']], 'soft-light'); g(sx - 8, sy - 112, 210, [[0, 'rgba(255,214,120,.75)'], [.3, 'rgba(255,200,100,.28)'], [1, 'rgba(255,190,90,0)']], 'screen');
  for (const e of p.eyes) g(e.x, e.y, 62, [[0, 'rgba(255,226,150,.5)'], [.4, 'rgba(255,220,140,.18)'], [1, 'rgba(255,214,130,0)']], 'screen');
  x.restore(); return p;
}
const EYES = { x: 1230, y: 60, w: 680, h: 420 };   // the part of the lab seen from close by
const sheet = (scale, a) => { const p = a ? new Paper(a.w, a.h, scale, a.x, a.y, 1.7) : new Paper(LAB.w, LAB.h, scale); p.eyes = lab(p); return p; };
const PICTURES = {
  lab: () => sheet(1.25), 'lab-night': () => night(sheet(1.25)), big: () => sheet(3.2, { x: 0, y: 0, w: LAB.w, h: LAB.h }), eyes: () => sheet(3.6, EYES), 'eyes-night': () => night(sheet(3.6, EYES)),
  // the rubber of the eyepieces, as a swatch
  rubber() { const p = new Paper(300, 300, 1.6); p.tone(rect(-60, -60, 420, 420, 0), DARK, { shade: DARK_D, wash: .8, tooth: .4, press: () => .45 }); return p; },
};
const SET = { flagellate: [.5, .94], cestode: [0, .95] };   // angle and size on the page
for (const [n, f] of Object.entries(FIGURE)) PICTURES[n] = () => { const p = new Paper(400, 400, 1.6, -200, -200); f(p); if (!SET[n]) return p; const q = new Paper(400, 400, 1.6, -200, -200); q.x.rotate(SET[n][0]); q.x.scale(SET[n][1], SET[n][1]); q.x.drawImage(p.c, -200, -200, 400, 400); return q; };
