/* Jelly drag, throw and press swell: glass that stretches along a drag, flies on when let go, and settles on an underdamped spring. */

import { env } from './env';
import { kick, onTick, wake } from './loop';
import { SPRING, jellyTarget, springStep, tossStep } from './math';

export interface JellyOptions {
  stiffness?: number;
  damping?: number;
  /** lengthening per px of recent motion along the drag (default 0.008) */
  stretch?: number;
  /** thinning per px on the other axis (default 0.004) */
  squash?: number;
  /** recent motion counted at most, px (default 60, so about 1.5x at most) */
  maxDelta?: number;
  /** velocity kick on press, the small swell before the drag starts (default 1.6) */
  press?: number;
  /** on first grab, stop CSS animations and pin the element at its current place with left/top (default true) */
  detach?: boolean;
  /** let go while moving and it flies on, slows down and bounces off the edges of its offsetParent (default false). Off under reduced motion. */
  toss?: boolean;
  /** seconds in which a thrown piece's speed falls to 37% (default 0.55) */
  friction?: number;
  /** share of the speed kept at a bounce (default 0.62) */
  bounce?: number;
  /** a thrown piece hit an edge: the point in client coordinates and its speed in px/s. A good place for `stage.ripple` and `stage.splash`. */
  onHit?(clientX: number, clientY: number, speed: number): void;
  /** called when a drag starts / ends */
  onGrab?(ev: PointerEvent): void;
  onRelease?(ev: PointerEvent): void;
}

export interface Handle { destroy(): void }
export interface JellyHandle extends Handle { readonly dragging: boolean; readonly flying: boolean }

/** A throw is at most this fast, and slower than `MIN` it just stops, px/s. */
const MAX = 2600, MIN = 80;

/**
 * Make an absolutely positioned element draggable with a jelly stretch.
 * The element is moved with `left`/`top` (relative to its offsetParent) and scaled with `transform`.
 */
export function attachJelly(el: HTMLElement, o: JellyOptions = {}): JellyHandle {
  const sp = { stiffness: o.stiffness ?? SPRING.stiffness, damping: o.damping ?? SPRING.damping };
  const j = { sx: 1, sy: 1, vx: 0, vy: 0, dx: 0, dy: 0, on: false, live: false };
  let px = 0, py = 0, ox = 0, oy = 0, bx = 0, by = 0;
  const f = { on: false, x: 0, y: 0, vx: 0, vy: 0 };   /* the flight after a throw: left/top and px/s */
  let log: Array<[number, number, number]> = [];       /* the last 80ms of the drag: time, x, y */
  const down = (ev: PointerEvent) => {
    j.on = true; f.on = false; log = [[ev.timeStamp, ev.clientX, ev.clientY]]; el.setPointerCapture(ev.pointerId);
    if (o.detach !== false) {
      const par = (el.offsetParent || document.body).getBoundingClientRect(), r = el.getBoundingClientRect();
      el.style.animation = 'none'; el.style.transform = 'none';
      ox = r.left - par.left; oy = r.top - par.top;
      el.style.left = ox + 'px'; el.style.top = oy + 'px'; el.style.right = 'auto';
    } else { ox = el.offsetLeft; oy = el.offsetTop; }
    bx = px = ev.clientX; by = py = ev.clientY;
    if (!env.reducedMotion) { const p = o.press ?? 1.6; j.live = true; j.vx += p; j.vy += p; }
    o.onGrab?.(ev); wake();
  };
  const move = (ev: PointerEvent) => {
    if (!j.on) return;
    el.style.left = ox + ev.clientX - bx + 'px'; el.style.top = oy + ev.clientY - by + 'px';
    j.dx += ev.clientX - px; j.dy += ev.clientY - py; px = ev.clientX; py = ev.clientY; wake();
    log.push([ev.timeStamp, px, py]); while (log.length > 2 && ev.timeStamp - log[0][0] > 80) log.shift();
  };
  const up = (ev: PointerEvent) => {
    if (!j.on) return;
    j.on = false;
    const a = log[0], b = log[log.length - 1], dt = (b[0] - a[0]) / 1000;
    if (o.toss && ev.type === 'pointerup' && !env.reducedMotion && dt > 0.008 && ev.timeStamp - b[0] < 60) {
      const vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt, v = Math.hypot(vx, vy), k = v > MAX ? MAX / v : 1;
      if (v > MIN) { f.on = j.live = true; f.x = el.offsetLeft; f.y = el.offsetTop; f.vx = vx * k; f.vy = vy * k; }
    }
    o.onRelease?.(ev); kick(300);
  };
  /* one step of the flight; a hit squashes the piece along the way it came */
  const fly = () => {
    const par = (el.offsetParent as HTMLElement | null) || document.body, x0 = f.x, y0 = f.y;
    /* let go outside the edge, it turns back from where it is instead of jumping to the edge */
    const [x, vx, hx] = tossStep(f.x, f.vx, Math.min(0, f.x), Math.max(0, par.clientWidth - el.offsetWidth, f.x), o), [y, vy, hy] = tossStep(f.y, f.vy, Math.min(0, f.y), Math.max(0, par.clientHeight - el.offsetHeight, f.y), o);
    Object.assign(f, { x, y, vx, vy }); j.dx += x - x0; j.dy += y - y0;
    el.style.left = x.toFixed(2) + 'px'; el.style.top = y.toFixed(2) + 'px';
    const hit = Math.max(hx, hy);
    if (hit > MIN) {
      if (hx > MIN) { j.vx -= Math.min(6, hx * 0.005); j.vy += Math.min(3, hx * 0.0025); }
      if (hy > MIN) { j.vy -= Math.min(6, hy * 0.005); j.vx += Math.min(3, hy * 0.0025); }
      const r = par.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      o.onHit?.(r.left + x + (hx ? (vx > 0 ? 0 : w) : w / 2), r.top + y + (hy ? (vy > 0 ? 0 : h) : h / 2), hit);
    }
    if (Math.hypot(vx, vy) < 10) f.on = false;
  };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  const stop = onTick(({ steps }) => {
    for (let s = 0; s < steps && j.live; s++) {
      if (f.on) fly();
      const [tx, ty] = jellyTarget(j.dx, j.dy, o.stretch, o.squash, o.maxDelta); j.dx *= 0.6; j.dy *= 0.6;
      [j.sx, j.vx] = springStep(j.sx, j.vx, tx, sp); [j.sy, j.vy] = springStep(j.sy, j.vy, ty, sp);
      if (!j.on && !f.on && Math.abs(j.sx - 1) + Math.abs(j.sy - 1) + Math.abs(j.vx) + Math.abs(j.vy) < 0.004) { j.sx = j.sy = 1; j.vx = j.vy = 0; j.live = false; }
      el.style.transform = 'scale(' + j.sx.toFixed(4) + ',' + j.sy.toFixed(4) + ')';
    }
    return j.live || j.on;
  });
  return {
    get dragging() { return j.on; },
    get flying() { return f.on; },
    destroy() {
      stop();
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
    },
  };
}

export interface PressSwellOptions {
  /** scale at the peak (default 1.07; a hold button uses 1.7) */
  scale?: number;
  /** ms of holding to reach the peak with an ease-out; 0 = spring straight to the peak (default 0) */
  hold?: number;
  /** with `hold`: let go by itself at the peak, with a small bounce (default true) */
  releaseAtPeak?: boolean;
  stiffness?: number;
  /** default 9: a little more bounce than the drag spring */
  damping?: number;
  /** also respond to Space / Enter (default true) */
  keyboard?: boolean;
  /** reached the peak of a hold */
  onPeak?(): void;
  /** every frame the scale changes, e.g. to raise a lens's magnification with it */
  onScale?(scale: number): void;
}

/** Grow while pressed and spring back on release. Writes `transform: scale()` on the element. */
export function attachPressSwell(el: HTMLElement, o: PressSwellOptions = {}): Handle {
  const peak = o.scale ?? 1.07, hold = o.hold ?? 0, sp = { stiffness: o.stiffness ?? SPRING.stiffness, damping: o.damping ?? 9 };
  const st = { on: false, live: false, s: 1, v: 0, t: 0 };
  const down = () => { st.on = true; st.live = true; st.t = performance.now(); wake(); };
  const up = () => { if (st.on) { st.on = false; wake(); } };
  const pd = (ev: PointerEvent) => { el.setPointerCapture(ev.pointerId); down(); };
  const kd = (ev: KeyboardEvent) => { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat && !ev.isComposing) down(); };
  const cm = (ev: Event) => ev.preventDefault();
  el.addEventListener('pointerdown', pd); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  if (o.keyboard !== false) { el.addEventListener('keydown', kd); el.addEventListener('keyup', up); el.addEventListener('blur', up); }
  if (hold) el.addEventListener('contextmenu', cm);
  const stop = onTick(({ steps }) => {
    if (!st.live) return false;
    const prev = st.s;
    if (env.reducedMotion) { st.s = st.on ? 1 + (peak - 1) * 0.43 : 1; st.live = st.on; }
    else {
      for (let i = 0; i < Math.max(1, steps) && st.live; i++) {
        if (st.on && hold) {
          const h = Math.min(1, (performance.now() - st.t) / hold);
          st.s = 1 + (peak - 1) * (1 - Math.pow(1 - h, 2)); st.v = 0;
          if (h >= 1 && o.releaseAtPeak !== false) { st.on = false; st.v = -8; o.onPeak?.(); }
        } else {
          [st.s, st.v] = springStep(st.s, st.v, st.on ? peak : 1, sp);
          if (!st.on && Math.abs(st.s - 1) + Math.abs(st.v) < 0.003) { st.s = 1; st.v = 0; st.live = false; }
        }
      }
    }
    if (st.s !== prev) { el.style.transform = 'scale(' + st.s.toFixed(4) + ')'; o.onScale?.(st.s); }
    return st.live;
  });
  return {
    destroy() {
      stop();
      el.removeEventListener('pointerdown', pd); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      el.removeEventListener('keydown', kd); el.removeEventListener('keyup', up); el.removeEventListener('blur', up); el.removeEventListener('contextmenu', cm);
    },
  };
}
