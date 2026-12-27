// The trip into the drawn microscope: the view moves in on its two eyepieces, a round image opens
// in each, the two slide together into one field, and the photo comes into focus.
import { LAB } from './art';
import { ring, fused, type Round } from './fuse';

export interface Slide { id: string; load: () => Promise<string> }
export interface FusedView {
  root: HTMLElement; field: HTMLElement; imgs: [HTMLImageElement, HTMLImageElement]; right: HTMLElement;
  shade: SVGPathElement; rim: SVGPathElement; inner: SVGPathElement; outer: SVGPathElement; seam: SVGGElement; rings: [SVGPathElement, SVGPathElement];
}
export interface StageOptions {
  host: HTMLElement; box: HTMLElement;
  /** The pointer may move inside this area without leaving the eyepiece (picture and controls). */
  zone: HTMLElement; scene: HTMLElement; button: HTMLElement;
  /** What the two eyes see: photos inside, rims and seam as SVG paths. */
  view: FusedView;
  slides: Slide[];
  onSlide?: (index: number | null) => void;
  /** Called once the photo is sharp, and again with false when it leaves focus. */
  onSharp?: (sharp: boolean) => void;
  /** Someone clicked past an opened thing. */
  onAway?: () => void;
}
const TRAVEL = 1.25, MERGE = 1.9, FOCUS = 1.5;  // seconds
const STAY = 9000, MIN_SIDE = 220;
const WIDE = 1000;                           // from this width the text stands on the wall beside the microscope
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function createStage(o: StageOptions) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const imgs = o.view.imgs;
  let slides = o.slides, current = -1, request = 0, timer = 0, dwell = 0, dead = false, touch = false, looking = false, visible = true, hasPhoto = false, hands = false;
  let W = 1, H = 1, cx = 0, cy = 0, big = 1, raf = 0, last = 0, sharp = false;
  // Where we are: distance travelled 0..1, merging 0..1, focus error 0..1
  let at = 0, merge = 0, blur = 1, wantBlur = 1, manual = 0, zoom = 1, wantZoom = 1;
  // A thing on the bench seen from close by: where the view came from and how far it has got
  type Cam = { k: number; x: number; y: number }; type Place = readonly [number, number, number, number];
  let place: Place | null = null, from: Cam | null = null, go = 1, shift = 0;
  const pan = { x: 0, y: 0 }, wantPan = { x: 0, y: 0 };

  const mid = { x: (LAB.eyes[0].x + LAB.eyes[1].x) / 2, y: (LAB.eyes[0].y + LAB.eyes[1].y) / 2 }, gap = LAB.eyes[1].x - LAB.eyes[0].x;
  // At rest the drawing covers the box like a photo, with the microscope on the right (wide) or in the middle (phone).
  // Close up, the eyepieces stand about one field apart
  const rest = () => {
    const k = Math.max(H / LAB.h, W / LAB.w), mx = (LAB.scope.x + LAB.scope.w / 2) * k;
    return { k, x: clamp((W >= WIDE ? W * 0.8 : W / 2) - mx + shift, W - LAB.w * k, 0), y: (H - LAB.h * k) * 0.35 };
  };
  const scopeBox = () => { const r = rest(), q = LAB.scope; return { x: r.x + q.x * r.k, y: r.y + q.y * r.k, w: q.w * r.k, h: q.h * r.k }; };
  const closeUp = (p: Place): Cam => {
    const wide = W >= WIDE, k = Math.min((W * (wide ? 0.5 : 0.86)) / p[2], (H * 0.74) / p[3], rest().k * 5.5);
    return { k, x: Math.max((wide ? W * 0.7 : W / 2) - (p[0] + p[2] / 2) * k, W - LAB.w * k), y: Math.max(H / 2 - (p[1] + p[3] / 2) * k, H - LAB.h * k) };
  };
  const headBox = () => { const r = rest(), q = LAB.head; return { x: r.x + q.x * r.k, y: r.y + q.y * r.k, w: q.w * r.k, h: q.h * r.k }; };
  const camera = (): Cam => {
    const to = place ? closeUp(place) : approach(); if (!from || go >= 1) return to;
    // Zoom at an even pace about one fixed point; a move sideways at the same size is a plain slide
    const t = ease(go), k = from.k * Math.pow(to.k / from.k, t), f = Math.abs(to.k / from.k - 1) < 0.25 ? t : (k - from.k) / (to.k - from.k);
    return { k, x: lerp(from.x, to.x, f), y: lerp(from.y, to.y, f) };
  };
  const approach = (): Cam => {
    const r = rest(), t = ease(at), near = big / gap, k = r.k * Math.pow(near / r.k, t);
    const f = near === r.k ? t : (k - r.k) / (near - r.k), g = 1 - (1 - f) * (r.k / k);   // the eyepieces drift to the middle as they grow
    return { k, x: lerp(r.x + mid.x * r.k, cx, g) - mid.x * k, y: lerp(r.y + mid.y * r.k, cy, g) - mid.y * k };
  };

  /** Two round images that flow into one, the way two eyes settle on a single picture */
  function paintView(c: Cam, m: number) {
    const v = o.view, seen = clamp(m / 0.14); v.root.style.opacity = String(seen); v.root.style.visibility = seen ? 'visible' : 'hidden'; if (!seen) return;
    const e = ease(clamp((m - 0.1) / 0.9)), round = clamp((m - 0.05) / 0.3);
    const at2 = LAB.eyes.map(p => ({ x: lerp(c.x + p.x * c.k, cx, e), y: lerp(c.y + p.y * c.k, cy, e), r: lerp(p.a * 0.86 * c.k, big, e), flat: lerp(p.b / p.a, 1, ease(round)), tilt: LAB.tilt })) as [Round, Round];
    const [A, B] = at2, r = A.r, d = Math.hypot(B.x - A.x, B.y - A.y), rim = r * 0.17;
    // How strongly the outlines pull towards each other; nothing at either end
    const pull = r * 1.15 * Math.sin(Math.PI * clamp(e * 1.02)), meet = clamp((2.3 * r - d) / (0.95 * r));
    const hole = fused(A, B, pull, 0);
    v.field.style.clipPath = `path("${hole}")`;
    v.shade.setAttribute('d', hole); v.shade.setAttribute('stroke-width', String(r * 0.1)); v.shade.style.filter = `blur(${(r * 0.035).toFixed(1)}px)`;
    const edge = fused(A, B, pull, rim);
    v.rim.setAttribute('d', hole + edge); v.inner.setAttribute('d', hole); v.outer.setAttribute('d', edge);
    // The walls between the images lose their edge and dissolve
    v.seam.style.opacity = String(Math.pow(1 - meet, 1.4)); v.seam.style.filter = meet > 0.01 && meet < 1 ? `blur(${(meet * r * 0.13).toFixed(1)}px)` : 'none'; v.seam.style.display = meet < 1 ? '' : 'none';
    v.rings.forEach((q, i) => { q.setAttribute('d', ring(at2[i], rim / 2)); q.setAttribute('stroke-width', rim.toFixed(1)); });
    // The right image fades in across a band that widens until both cover the same place
    const ang = Math.atan2(B.y - A.y, B.x - A.x), soft = lerp(0.5, r * 1.1, meet), ux = Math.cos(ang), uy = Math.sin(ang), half = (Math.abs(ux) * W + Math.abs(uy) * H) / 2, off = ((A.x + B.x) / 2 - W / 2) * ux + ((A.y + B.y) / 2 - H / 2) * uy + half;
    const mask = d > 1 ? `linear-gradient(${(ang * 180 / Math.PI + 90).toFixed(2)}deg, transparent ${(off - soft).toFixed(1)}px, #000 ${(off + soft).toFixed(1)}px)` : 'none';
    v.right.style.setProperty('-webkit-mask-image', mask); v.right.style.setProperty('mask-image', mask);
    imgs.forEach((im, i) => {
      if (!im.naturalWidth) return;
      const q = at2[i], R = q.r * 1.03, asp = im.naturalWidth / im.naturalHeight, w = 2 * R * (asp > 1 ? asp : 1) * 1.04 * zoom, h = 2 * R * (asp > 1 ? 1 : 1 / asp) * 1.04 * zoom, out = clamp(blur + Math.abs(manual));
      im.style.width = w + 'px'; im.style.height = h + 'px';
      im.style.transform = `translate(${q.x - w / 2 - pan.x * (w / 2 - R)}px, ${q.y - h / 2 - pan.y * (h / 2 - R)}px)`;
      im.style.filter = out > 0.004 ? `blur(${(out * out * R * 0.16 + out * 1.5).toFixed(2)}px) brightness(${(1 + out * 0.12).toFixed(3)})` : 'none';
    });
  }
  function paint() {
    const c = camera();
    o.scene.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.k})`; o.host.style.setProperty('--near', clamp((c.k / rest().k - 1.15) / 0.7).toFixed(3));
    paintView(c, clamp(merge));
    o.host.style.setProperty('--look', clamp(looking ? merge * 1.4 : merge).toFixed(3));
  }
  const tick = (now: number) => {
    raf = 0; const dt = Math.min(0.06, (now - last) / 1000 || 0.016), n = 1; last = now;
    if (go < 1) go = reduced ? 1 : Math.min(1, go + dt / 0.85);
    if (reduced) { at = looking ? n : 0; merge = looking ? 1 : 0; blur = looking ? wantBlur : 1; zoom = wantZoom; }
    else if (looking) {
      if (at < n) at = Math.min(n, at + dt / TRAVEL); else if (merge < 1) merge = Math.min(1, merge + dt / MERGE);
      if (merge > 0.9) blur = wantBlur < blur ? Math.max(wantBlur, blur - dt / FOCUS) : Math.min(wantBlur, blur + dt * 2.4);
    } else { blur = Math.min(1, blur + dt * 3); if (merge > 0) merge = Math.max(0, merge - dt / 0.75); else at = Math.max(0, at - (dt / TRAVEL) * 1.5); }
    zoom += (wantZoom - zoom) * (1 - Math.exp(-dt * 7)); pan.x += (wantPan.x - pan.x) * (1 - Math.exp(-dt * 5)); pan.y += (wantPan.y - pan.y) * (1 - Math.exp(-dt * 5));
    const now2 = looking && merge === 1 && blur < 0.06 && Math.abs(manual) < 0.08;
    if (now2 !== sharp) { sharp = now2; o.onSharp?.(sharp); if (sharp && !hands) { clearTimeout(timer); timer = window.setTimeout(next, STAY); } }
    paint();
    const still = go < 1 ? false : looking ? at === n && merge === 1 && blur === wantBlur && Math.abs(zoom - wantZoom) < 0.002 && Math.hypot(pan.x - wantPan.x, pan.y - wantPan.y) < 0.002 : at === 0 && merge === 0 && blur === 1;
    // A layer kept for moving is drawn at its old size and stays soft; let it be redrawn once it rests
    o.scene.style.willChange = still ? 'auto' : 'transform';
    if (visible && !dead) { if (!still) request0(); }
  };
  function request0() { if (!raf && visible && !dead) { if (performance.now() - last > 400) last = performance.now(); raf = requestAnimationFrame(tick); } }

  const pick = () => { if (slides.length < 2) return slides.length - 1; let i = current; while (i === current) i = Math.floor(Math.random() * slides.length); return i; };
  async function next() {
    clearTimeout(timer); if (!slides.length || dead) return;
    const mine = ++request;
    for (let tries = 0; tries < 8; tries++) {
      const i = pick();
      try {
        const url = await slides[i].load(), probe = new Image(); probe.src = url; await probe.decode();
        if (mine !== request || dead) return;
        // Very small photos look coarse across the whole field: draw another one
        if (tries < 7 && Math.min(probe.naturalWidth, probe.naturalHeight) < MIN_SIDE) { current = i; continue; }
        // Turn the focus away, swap the slide, focus again
        wantBlur = 1; request0(); const t0 = performance.now();
        while (hasPhoto && looking && !reduced && blur < 0.97 && performance.now() - t0 < 700) await new Promise(r => setTimeout(r, 16));
        if (mine !== request || dead) return;
        current = i; hasPhoto = true; imgs.forEach(im => { im.src = url; }); await imgs[0].decode().catch(() => {});
        if (mine !== request || dead) return;
        wantPan.x = wantPan.y = 0; manual = 0; o.host.dispatchEvent(new Event('scope-reset'));
        if (looking) o.onSlide?.(i);
        wantBlur = 0; request0(); return;
      } catch { current = i; /* broken photo: try another one */ }
    }
  }
  const enter = () => {
    if (looking || dead || place) return; looking = true; hands = false; o.host.dataset.looking = 'true'; o.button.setAttribute('aria-pressed', 'true');
    if (current >= 0 && hasPhoto) o.onSlide?.(current); else next();
    last = performance.now(); request0();
  };
  const leave = () => {
    clearTimeout(dwell); dwell = 0; if (!looking) return;
    looking = false; sharp = false; delete o.host.dataset.looking; o.button.setAttribute('aria-pressed', 'false'); clearTimeout(timer); o.onSlide?.(null); o.onSharp?.(false);
    wantZoom = 1; manual = 0; wantPan.x = wantPan.y = 0; o.host.dispatchEvent(new Event('scope-reset')); request0();
    window.setTimeout(() => { if (!looking && !dead) next(); }, 1300);   // another random slide for the next visit
  };

  const move = (e: PointerEvent) => {
    const r = o.box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (looking) {
      if (!(e.target as HTMLElement).closest('[data-controls]')) { wantPan.x = clamp((x - cx) / big, -1, 1); wantPan.y = clamp((y - cy) / big, -1, 1); request0(); }
      const z = o.zone.getBoundingClientRect();
      if (e.pointerType !== 'touch' && (x < cx - big - 90 || e.clientX > z.right + 20 || e.clientY < z.top - 20 || e.clientY > z.bottom + 20)) leave();
      return;
    }
    if (hold !== null && !place) {
      const d = e.clientX - hold.x;
      if (hold.moved || Math.abs(d) > 7) { hold.moved = true; clearTimeout(dwell); dwell = 0; const k = rest().k, lo = W - LAB.w * k; shift = 0; const base = rest().x; shift = clamp(hold.at + d, lo, 0) - base; layout(); }
      return;
    }
    if (e.pointerType === 'touch' || place) return;
    const q = headBox(), near = x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h;
    if (near && !dwell) dwell = window.setTimeout(() => { dwell = 0; enter(); }, 220);
    if (!near && dwell) { clearTimeout(dwell); dwell = 0; }
  };
  // Pull the bench sideways where it is wider than the screen
  let hold: { x: number; at: number; moved: boolean } | null = null;
  const press = (e: PointerEvent) => { if (!looking && !place && e.button === 0) hold = { x: e.clientX, at: rest().x, moved: false }; };
  const drop = () => { const h = hold; if (h?.moved) setTimeout(() => { if (hold === h) hold = null; }, 0); else hold = null; };
  const swallow = (e: MouseEvent) => { if (hold?.moved) { e.stopPropagation(); e.preventDefault(); hold = null; return; } if (place && !(e.target as HTMLElement).closest('button')) o.onAway?.(); };
  const settle = () => { o.box.scrollLeft = 0; o.box.scrollTop = 0; };
  const down = (e: PointerEvent) => { touch = e.pointerType === 'touch'; };
  const click = (e: MouseEvent) => { if (looking && !(e.detail === 0 && !touch)) { next(); return; } looking ? leave() : enter(); };
  const out = (e: MouseEvent) => { if ((e.target as HTMLElement).closest('[data-leave]')) leave(); };
  const keys = (e: KeyboardEvent) => { if (!looking) return; if (e.key === 'Escape') leave(); if (e.key === 'ArrowRight' && !(e.target as HTMLElement).closest('[data-controls]')) { e.preventDefault(); next(); } };
  const exit = (e: PointerEvent) => { if (e.pointerType !== 'touch') leave(); };
  const layout = () => { const r = o.box.getBoundingClientRect(); W = Math.max(1, o.box.clientWidth || r.width); H = Math.max(1, o.box.clientHeight || r.height); 
    big = Math.min(H * (W >= WIDE ? 0.345 : 0.42), W * 0.44); cx = W >= WIDE ? Math.min(W * 0.7, W - big * 1.3) : W / 2; cy = W >= WIDE ? H * 0.43 : H / 2;
    const q = headBox(), sb = scopeBox(), put = (n: string, v: number) => o.host.style.setProperty(n, v + 'px');
    put('--fd', big * 2); put('--cx', cx); put('--cy', cy); put('--sx', q.x); put('--sy', q.y); put('--sw', q.w); put('--sh', q.h); put('--hx', sb.x + sb.w / 2); put('--hy', sb.y + sb.h); o.host.style.setProperty('--k', rest().k.toFixed(4)); o.host.toggleAttribute('data-wider', LAB.w * rest().k > W + 40); paint(); };
  const ro = new ResizeObserver(layout); ro.observe(o.box);
  const show = (v: boolean) => { visible = v; if (v) { last = performance.now(); request0(); } };
  const io = new IntersectionObserver(([e]) => { show(e.isIntersecting && !document.hidden); if (!e.isIntersecting) leave(); }); io.observe(o.box);
  const vis = () => { if (document.hidden) clearTimeout(timer); else if (looking && !hands) timer = window.setTimeout(next, STAY); show(!document.hidden); };
  o.host.addEventListener('pointermove', move); o.host.addEventListener('pointerleave', exit); o.host.addEventListener('click', out);
  o.box.addEventListener('pointerdown', press); window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop); o.box.addEventListener('click', swallow, true); o.box.addEventListener('scroll', settle);
  o.button.addEventListener('pointerdown', down); o.button.addEventListener('click', click);
  window.addEventListener('keydown', keys); document.addEventListener('visibilitychange', vis);
  layout(); next();

  // Once someone works the controls the slide stays until they ask for the next one
  const handsOn = () => { hands = true; clearTimeout(timer); };
  return {
    leave, next,
    /** Go and look at a thing on the bench, or step back */
    visit: (p: Place | null) => { if (p === place) return; if (looking) leave(); clearTimeout(dwell); dwell = 0; from = camera(); go = 0; place = p; o.host.toggleAttribute('data-visiting', !!p); last = performance.now(); request0(); },
    /** Slide the bench until a thing is on the screen */
    reveal: (p: Place) => { if (place || looking) return; const r = rest(), a = r.x + p[0] * r.k, b = a + p[2] * r.k; if (a < 12) shift += 12 - a; else if (b > W - 12) shift -= b - W + 12; layout(); },
    focus: (v: number) => { handsOn(); manual = v; request0(); },
    objective: (z: number) => { handsOn(); if (z !== wantZoom && !reduced) blur = Math.max(blur, 0.55); wantZoom = z; request0(); },
    setSlides: (s: Slide[]) => { slides = s; current = -1; hasPhoto = false; next(); },
    dispose: () => {
      dead = true; request++; clearTimeout(timer); clearTimeout(dwell); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      o.host.removeEventListener('pointermove', move); o.host.removeEventListener('pointerleave', exit); o.host.removeEventListener('click', out);
      o.box.removeEventListener('pointerdown', press); window.removeEventListener('pointerup', drop); window.removeEventListener('pointercancel', drop); o.box.removeEventListener('click', swallow, true); o.box.removeEventListener('scroll', settle);
      o.button.removeEventListener('pointerdown', down); o.button.removeEventListener('click', click);
      window.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', vis);
    },
  };
}
export type Stage = ReturnType<typeof createStage>;
