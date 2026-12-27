// The hand of the guided tour: it moves a drawn cursor over the real page, presses real buttons and types into real fields.
export class Stopped extends Error {}
export class Missing extends Error {}

export type Target = string | (() => Element | null | undefined);
export interface Props { cursor: HTMLElement; ring: HTMLElement; dock: HTMLElement }
/** Shared by every run, so pausing or changing the speed works in the middle of a movement. */
export interface Pace { paused: boolean; speed: number }

const TALL_WAIT = 15000;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function visible(el: Element | null | undefined): el is HTMLElement {
  if (!el?.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}
/** The first visible button or link inside `scope` whose text contains `text` */
export const labelled = (text: string, scope = '#root') => () =>
  [...document.querySelectorAll(`:is(${scope}) :is(button, a, summary, [role="option"])`)].find(el => visible(el) && !(el as HTMLButtonElement).disabled && el.textContent!.includes(text));
const first = (t: Target) => (typeof t === 'string' ? [...document.querySelectorAll(t)].find(visible) : t()) || null;

/** Where the cursor is and what is highlighted. Lives as long as the tour; the runs come and go. */
export class Pointer {
  x = innerWidth / 2; y = innerHeight * 0.45;
  private ring: Element | null = null;
  private raf = 0;
  private drawn = '';
  constructor(readonly parts: Props) { this.frame(); }
  highlight(el: Element | null) { this.ring = el; }
  show(on: boolean) { this.parts.cursor.toggleAttribute('data-on', on); }
  press() {
    const c = this.parts.cursor;
    c.removeAttribute('data-press'); void c.offsetWidth; c.setAttribute('data-press', '');
  }
  dispose() { cancelAnimationFrame(this.raf); }
  private frame = () => {
    this.raf = requestAnimationFrame(this.frame);
    const { cursor, ring } = this.parts;
    cursor.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px)`;
    const r = visible(this.ring) ? this.ring.getBoundingClientRect() : null;
    const top = r ? Math.max(6, r.top - 8) : 0, bottom = r ? Math.min(innerHeight - 6, r.bottom + 8) : 0;
    const next = r && bottom - top > 20 ? [Math.max(6, r.left - 8), top, Math.min(innerWidth - 6, r.right + 8), bottom].map(Math.round).join() : '';
    if (next === this.drawn) return;
    this.drawn = next;
    ring.toggleAttribute('data-on', !!next);
    if (!next) return;
    const [l, t, right, b] = next.split(',').map(Number);
    Object.assign(ring.style, { left: `${l}px`, top: `${t}px`, width: `${right - l}px`, height: `${b - t}px` });
  };
}

export class Hand {
  /** Skip the show and only bring the page to where this step ends */
  quick = false;
  stopped = false;
  constructor(readonly pointer: Pointer, private pace: Pace, private navigate: (to: string) => void, private still: boolean) {}

  private check() { if (this.stopped) throw new Stopped(); }
  private frame() { return new Promise<number>(r => requestAnimationFrame(r)); }
  private rest(ms: number) { return new Promise(r => setTimeout(r, ms)); }

  /** Runs `draw` from 0 to 1. Time stands still while paused; a quick run jumps to the end. */
  private async animate(ms: number, draw: (k: number) => void) {
    let done = 0, last = performance.now();
    while (done < ms && !this.quick) {
      const now = await this.frame();
      this.check();
      if (!this.pace.paused) done += Math.min(100, now - last) * this.pace.speed;
      last = now;
      draw(clamp(done / ms, 0, 1));
    }
    this.check();
    draw(1);
  }
  wait(ms: number) { return this.animate(ms, () => {}); }

  /** Waits for something to appear on the page */
  async until(target: Target, ms = TALL_WAIT): Promise<HTMLElement> {
    const end = performance.now() + ms;
    for (;;) {
      this.check();
      const el = first(target);
      if (visible(el)) return el;
      if (performance.now() > end) throw new Missing(String(target));
      await this.rest(50);
    }
  }
  has(target: Target) { return visible(first(target)); }

  async go(route: string) {
    // The same page again keeps its state, so step out first
    if (location.hash.slice(1).split('?')[0] === route.split('?')[0]) { this.navigate('/bookmarks'); await this.rest(80); this.check(); }
    this.navigate(route);
    await this.rest(60);
    this.check();
  }

  /** Brings it between the bars at the top and the tour's own panel at the bottom */
  async reveal(target: Target, top = false) {
    const el = await this.until(target);
    let box: HTMLElement | null = el.parentElement, fixed = getComputedStyle(el).position === 'fixed';
    for (; box && box !== document.body; box = box.parentElement) {
      const s = getComputedStyle(box);
      if (/auto|scroll/.test(s.overflowY) && box.scrollHeight > box.clientHeight + 4) {
        const b = box.getBoundingClientRect(), r = el.getBoundingClientRect(), low = Math.min(b.bottom, this.pointer.parts.dock.getBoundingClientRect().top) - 24;
        if (r.top < b.top + 12 || r.bottom > low) await this.scroll(box, box.scrollTop + r.top - b.top - Math.max(12, (low - b.top - r.height) / 2));
      }
      if (s.position === 'fixed' || (s.position === 'sticky' && s.overflowY !== 'visible') || box.matches('nav.site-nav')) fixed = true;
    }
    if (fixed) return el;
    const r = el.getBoundingClientRect(), path = location.hash.slice(1);
    const head = (/^\/learn\/[st]\//.test(path) ? 184 : path.startsWith('/learn') ? 132 : 64) + 16;
    const foot = this.pointer.parts.dock.getBoundingClientRect().top - 24, room = foot - head;
    if (!top && r.top >= head && r.bottom <= foot) return el;
    // A little out of sight: move only as far as needed, so that what surrounds it stays
    const under = r.bottom - foot;
    if (!top && under > 0 && under < 240 && r.top - under >= head) await this.scroll(document.documentElement, scrollY + under);
    else await this.scroll(document.documentElement, scrollY + r.top - head - (top || r.height > room ? 0 : (room - r.height) / 2));
    return el;
  }
  private async scroll(box: HTMLElement, to: number) {
    const from = box.scrollTop, end = clamp(to, 0, box.scrollHeight - box.clientHeight), way = Math.abs(end - from);
    if (way < 2) return;
    await this.animate(this.still ? 1 : clamp(way * 0.7, 350, 1100), k => { box.scrollTop = from + (end - from) * ease(k); });
  }

  private spotOf(el: Element) {
    const r = el.getBoundingClientRect();
    if (el.matches('input:not([type="checkbox"], [type="range"]), textarea')) return { x: r.left + r.width * 0.86, y: r.top + r.height * 0.6 };   // not over the words
    return { x: r.left + Math.min(r.width / 2, 150), y: r.top + Math.min(r.height / 2, 90) };
  }

  /** Moves the cursor there, in a slight curve like a wrist does */
  async move(target: Target) {
    const el = await this.reveal(target), p = this.pointer, x = p.x, y = p.y, to = this.spotOf(el);
    const far = Math.hypot(to.x - x, to.y - y), bend = Math.min(60, far * 0.12);
    p.show(true);
    await this.animate(this.still ? 1 : clamp(300 + far * 0.75, 450, 1050), k => {
      const now = visible(el) ? this.spotOf(el) : to, e = ease(k), side = Math.sin(Math.PI * e) * bend, d = Math.max(1, far);
      p.x = x + (now.x - x) * e + ((to.y - y) / d) * side;
      p.y = y + (now.y - y) * e - ((to.x - x) / d) * side;
    });
    return el;
  }
  /** Presses without doing anything: for buttons that would start something the tour must not start */
  async press(target: Target) {
    const el = await this.move(target);
    await this.wait(180);
    if (!this.quick) this.pointer.press();
    await this.wait(260);
    return el;
  }
  async click(target: Target) {
    const el = await this.press(target);
    // React may have drawn the button again in the meantime
    (el.isConnected ? el : await this.until(target)).click();
    await this.rest(40);
    this.check();
  }
  private put(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    const kind = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  }
  async type(target: Target, text: string) {
    await this.press(target);
    for (let i = 1; i <= text.length; i++) {
      if (this.quick || this.still) i = text.length;
      this.put(await this.until(target) as HTMLInputElement, text.slice(0, i));
      await this.wait(/[a-z ]/i.test(text[i - 1]) ? 55 : 150);
    }
    await this.rest(40);
  }
  async choose(target: Target, value: string) {
    const el = await this.press(target);
    this.put(el as HTMLSelectElement, value);
    await this.rest(40);
  }
  /** Drags a slider through these values */
  async slide(target: Target, values: number[]) {
    const el = await this.move(target) as HTMLInputElement, min = +el.min, span = +el.max - min;
    let from = +el.value;
    for (const to of values) {
      await this.animate(750, k => {
        const v = from + (to - from) * ease(k), r = el.getBoundingClientRect();
        this.put(el, String(v));
        this.pointer.x = r.left + 8 + ((v - min) / span) * (r.width - 16); this.pointer.y = r.top + r.height / 2;
      });
      from = to;
    }
  }
  /** Hands a picture to a file input */
  async upload(target: string, load: () => Promise<Blob>) {
    const blob = await load();
    this.check();
    const input = document.querySelector<HTMLInputElement>(target);
    if (!input) throw new Missing(target);
    const list = new DataTransfer();
    list.items.add(new File([blob], '示範照片.jpg', { type: blob.type }));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  /** Rings it and dims the rest */
  async spot(target: Target | null, top = false) {
    this.pointer.highlight(target ? await this.reveal(target, top) : null);
  }

  /** The main menu: the bar on a wide screen, the drawer on a phone */
  async menu(label: string) {
    if (!this.has('nav.site-nav div[data-tour="nav"]')) { await this.click('nav.site-nav button[data-tour="nav"]'); await this.wait(250); }
    await this.click(labelled(label, 'nav.site-nav'));
  }
  /** The contents of the learning area: the sidebar, or its drawer */
  async contents(label: string) {
    const side = 'aside[data-tour="learn-sidebar"]', drawer = '[role="dialog"][aria-label="學習區目錄"]';
    await this.until(`${side} nav, [data-tour="learn-drawer"]`);
    if (!this.has(side)) { await this.click('[data-tour="learn-drawer"]'); await this.until(drawer); await this.wait(350); }
    await this.click(labelled(label, `${side}, ${drawer}`));
  }
}
