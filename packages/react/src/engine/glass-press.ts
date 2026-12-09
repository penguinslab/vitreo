/**
 * Pressed glass swells toward the finger, stretches when dragged, and springs back with a wobble on release.
 *
 * - Only **pressable glass**: button / a / [role=button] / [data-press] carrying `.glass` or `.glass-prominent`.
 *   List rows and sheet surfaces (content layer) do not swell. Opt out with `data-press="off"`
 * - Animates the individual CSS `translate` / `scale` properties (not `transform`), so it never fights
 *   motion-driven `transform` or the draggable sheet physics. **Elements that already have `translate` or
 *   `scale` when pressed (e.g. centred with a translate) are left alone** (overwriting would make them jump)
 * - Swell is size-aware (edges grow ~5px outward at any size): small pills clearly, wide bars slightly
 * - While held: a stiff spring follows the finger. On release: a bouncy spring (bounce 0.32) that keeps the velocity
 * - Does nothing when motion is reduced (`motionReduced()`), including the neighbour glow
 * - Pressing also lights nearby floating glass (`.glass`) briefly from the edge closest to the press point.
 *   Only `--lx` / `--ly` / `--lo` are written on each glass
 * - Installed once for the whole document (`installGlassPress`, called by GlassProvider; event delegation)
 */
import { motionReduced } from "./motion";

const SELECTOR = ".glass, .glass-prominent, [data-press]";
const INTERACTIVE = "button, a[href], [role='button'], [data-press]";

/** How far edges move outward when pressed (px), at any size. */
export const PRESS_GROW_PX = 5;
/** Max stretch when dragged (px); approached via rubber-banding. */
export const STRETCH_MAX_PX = 7;

/** Rubber band: resistance grows with distance, approaching `limit`. */
export function rubberband(offset: number, limit: number, c = 0.55): number {
  const a = Math.abs(offset);
  return (Math.sign(offset) * (a * limit * c)) / (limit + c * a);
}

/** Distance (px) from the press point within which nearby glass lights up. */
export const GLOW_REACH_PX = 120;
/**
 * Max glow on nearby glass (the pressed glass itself gets 1). Chosen so secondary text on the darkest glass
 * fill stays >= 4.5:1 against the worst backdrop (see the material contrast test).
 */
export const GLOW_MAX = 0.2;
/** How long nearby glow stays lit (ms). Fading out is a CSS opacity transition (0.15s). */
export const GLOW_MS = 220;

/** Glow on glass `d` px from the press point (0..GLOW_MAX). Quadratic falloff, 0 beyond reach. */
export function neighborGlow(d: number): number {
  if (!(d >= 0) || d >= GLOW_REACH_PX) return 0;
  return GLOW_MAX * (1 - d / GLOW_REACH_PX) ** 2;
}

/** Closest point inside a box to a point (the glow centre), and the distance to it. */
export function nearestOnRect(r: { left: number; top: number; width: number; height: number }, x: number, y: number) {
  const nx = Math.min(Math.max(x, r.left), r.left + r.width);
  const ny = Math.min(Math.max(y, r.top), r.top + r.height);
  return { x: nx, y: ny, d: Math.hypot(x - nx, y - ny) };
}

/** Light `.glass` near the pressed glass. Skips the pressed glass, its ancestors and descendants. */
function glowNeighbors(pressed: HTMLElement, x: number, y: number) {
  for (const g of Array.from(document.querySelectorAll<HTMLElement>(".glass"))) {
    if (g === pressed || g.contains(pressed) || pressed.contains(g)) continue;
    const r = g.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const p = nearestOnRect(r, x, y);
    const k = neighborGlow(p.d);
    if (k <= 0) continue;
    const lo = k.toFixed(3);
    g.style.setProperty("--lx", `${((p.x - r.left) / r.width) * 100}%`);
    g.style.setProperty("--ly", `${((p.y - r.top) / r.height) * 100}%`);
    g.style.setProperty("--lo", lo);
    // Turn it off later, unless a finger moved onto that glass meanwhile (lightHandlers wrote a new value).
    window.setTimeout(() => {
      if (g.style.getPropertyValue("--lo") === lo) g.style.setProperty("--lo", "0");
    }, GLOW_MS);
  }
}

/** Scale along one axis from its length (edges move PRESS_GROW_PX each; capped at 1.14). */
export function pressAxis(len: number): number {
  return Math.min(1.14, 1 + (2 * PRESS_GROW_PX) / Math.max(1, len));
}
/** Scale never exceeded while stretching (a 56px circle pulled 60px would otherwise reach 1.2x). */
export const PRESS_SCALE_MAX = 1.16;

/**
 * Target while held (offset and per-axis scale). Stretches along the drag and thins slightly across it
 * (roughly volume-preserving). dx, dy = finger movement since press (px).
 */
export function pressTarget(w: number, h: number, dx: number, dy: number) {
  // Per-axis (a single scale from the short side made wide bars swell too much along the long side).
  const gx = pressAxis(w), gy = pressAxis(h);
  const tx = rubberband(dx, STRETCH_MAX_PX);
  const ty = rubberband(dy, STRETCH_MAX_PX);
  const sx = Math.min(PRESS_SCALE_MAX, gx + (Math.abs(tx) / w) * 0.6 - Math.min(0.03, (Math.abs(ty) / h) * 0.3));
  const sy = Math.min(PRESS_SCALE_MAX, gy + (Math.abs(ty) / h) * 0.6 - Math.min(0.03, (Math.abs(tx) / w) * 0.3));
  return { tx: tx * 0.6, ty: ty * 0.6, sx, sy };
}

/** Stiffness and damping from motion's `visualDuration` / `bounce` (mass 1). */
export function springCoef(bounce: number, visualDuration: number) {
  const root = (2 * Math.PI) / (visualDuration * 1.2);
  const k = root * root;
  return { k, c: 2 * (1 - bounce) * Math.sqrt(k) };
}
const HOLD = springCoef(0, 0.16);
const RELEASE = springCoef(0.32, 0.42);

type Ch = { x: number; v: number; to: number };
type State = {
  el: HTMLElement;
  ch: [Ch, Ch, Ch, Ch]; // tx, ty, sx, sy
  pressed: boolean;
  w: number;
  h: number;
  ox: number;
  oy: number;
  pid: number;
  raf: number;
  last: number;
};
const states = new WeakMap<HTMLElement, State>();

function step(s: State, now: number) {
  const dt = Math.min(1 / 30, (now - s.last) / 1000 || 1 / 60);
  s.last = now;
  const { k, c } = s.pressed ? HOLD : RELEASE;
  let moving = false;
  // Sub-step (integrating a stiff spring once per 1/60s diverges).
  const n = Math.ceil(dt / (1 / 240));
  const h = dt / n;
  for (const ch of s.ch) {
    for (let i = 0; i < n; i++) {
      const a = k * (ch.to - ch.x) - c * ch.v;
      ch.v += a * h;
      ch.x += ch.v * h;
    }
    if (Math.abs(ch.v) > 0.002 || Math.abs(ch.to - ch.x) > 0.0005) moving = true;
  }
  const [tx, ty, sx, sy] = s.ch;
  if (!moving && !s.pressed) {
    s.el.style.removeProperty("translate");
    s.el.style.removeProperty("scale");
    s.raf = 0;
    states.delete(s.el);
    return;
  }
  s.el.style.translate = `${tx.x.toFixed(2)}px ${ty.x.toFixed(2)}px`;
  s.el.style.scale = `${sx.x.toFixed(4)} ${sy.x.toFixed(4)}`;
  s.raf = requestAnimationFrame((t) => step(s, t));
}

function run(s: State) {
  if (!s.raf) {
    s.last = performance.now();
    s.raf = requestAnimationFrame((t) => step(s, t));
  }
}

/** The pressable glass for a pressed element (walks up from it), or null. */
export function pressTargetOf(start: Element | null): HTMLElement | null {
  const el = start?.closest<HTMLElement>(SELECTOR) ?? null;
  if (!el || !el.matches(INTERACTIVE)) return null;
  if (el.getAttribute("data-press") === "off" || el.matches(":disabled, [aria-disabled='true']")) return null;
  return el;
}

/** Attach once to the document. Returns a function that detaches. */
export function installGlassPress(): () => void {
  if (typeof document === "undefined") return () => {};
  const active = new Map<number, State>();
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const el = pressTargetOf(e.target as Element);
    if (!el) return;
    if (motionReduced()) return;
    glowNeighbors(el, e.clientX, e.clientY);
    let s = states.get(el);
    if (!s) {
      // Leave elements that already have translate / scale alone (centring, another animation in flight).
      const cs = getComputedStyle(el);
      if ((cs.translate && cs.translate !== "none") || (cs.scale && cs.scale !== "none")) return;
      s = {
        el,
        ch: [
          { x: 0, v: 0, to: 0 },
          { x: 0, v: 0, to: 0 },
          { x: 1, v: 0, to: 1 },
          { x: 1, v: 0, to: 1 },
        ],
        pressed: false,
        w: 0,
        h: 0,
        ox: 0,
        oy: 0,
        pid: -1,
        raf: 0,
        last: 0,
      };
      states.set(el, s);
    }
    // Measure the untransformed box (offset* ignore the in-flight scale).
    s.w = el.offsetWidth || 1;
    s.h = el.offsetHeight || 1;
    s.pressed = true;
    s.pid = e.pointerId;
    s.ox = e.clientX;
    s.oy = e.clientY;
    const t = pressTarget(s.w, s.h, 0, 0);
    s.ch[0].to = t.tx;
    s.ch[1].to = t.ty;
    s.ch[2].to = t.sx;
    s.ch[3].to = t.sy;
    active.set(e.pointerId, s);
    run(s);
  };
  const onMove = (e: PointerEvent) => {
    const s = active.get(e.pointerId);
    if (!s) return;
    const t = pressTarget(s.w, s.h, e.clientX - s.ox, e.clientY - s.oy);
    s.ch[0].to = t.tx;
    s.ch[1].to = t.ty;
    s.ch[2].to = t.sx;
    s.ch[3].to = t.sy;
    run(s);
  };
  const onUp = (e: PointerEvent) => {
    const s = active.get(e.pointerId);
    if (!s) return;
    active.delete(e.pointerId);
    s.pressed = false;
    s.ch[0].to = 0;
    s.ch[1].to = 0;
    s.ch[2].to = 1;
    s.ch[3].to = 1;
    run(s);
  };
  const opts = { capture: true, passive: true } as const;
  document.addEventListener("pointerdown", onDown, opts);
  document.addEventListener("pointermove", onMove, opts);
  document.addEventListener("pointerup", onUp, opts);
  document.addEventListener("pointercancel", onUp, opts);
  return () => {
    document.removeEventListener("pointerdown", onDown, opts);
    document.removeEventListener("pointermove", onMove, opts);
    document.removeEventListener("pointerup", onUp, opts);
    document.removeEventListener("pointercancel", onUp, opts);
  };
}

/**
 * Short haptic tick (`navigator.vibrate`, e.g. Android Chrome). Touch devices only, and only when motion is not reduced.
 * Fire it only when an outcome is decided (a task completes, a swipe crosses its threshold), never on plain press:
 * haptics that fire too often get ignored.
 */
export function haptic(kind: "tick" | "commit" = "tick") {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function" || motionReduced()) return;
  if (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches) return;
  try {
    navigator.vibrate(kind === "tick" ? 6 : 14);
  } catch {
    /* not allowed outside a user gesture */
  }
}
