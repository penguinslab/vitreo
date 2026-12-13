/**
 * Motion constants (springs, throw thresholds) and helpers for animating outside motion components.
 *
 * - SPRING_SMALL: small things (rows, buttons, toasts). No overshoot
 * - SPRING_LARGE: large things (pushed screens, sheets, detail panels). Settles with a slight wobble
 * - THROW: commits a swipe-to-dismiss / swipe-back. Move 90px, or release faster than 500px/s
 *
 * Reduced motion (`<html data-motion="reduced">` or the OS setting) is applied to motion components by
 * `GlassProvider`'s `MotionConfig reducedMotion`. Code animating with WAAPI or its own rAF must check
 * `motionReduced()` and land without animating.
 */
export const SPRING_SMALL = { type: "spring", bounce: 0, visualDuration: 0.18 } as const;
export const SPRING_LARGE = { type: "spring", bounce: 0.08, visualDuration: 0.28 } as const;
export const THROW = { dist: 90, speed: 500 } as const;

/** Whether motion should stop (the "reduced" setting or the OS preference). Read on every call so changes apply immediately. */
export function motionReduced(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.getAttribute("data-motion") === "reduced") return true;
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Turn a spring into a CSS `linear()` easing (so WAAPI can play the same spring as motion).
 * Stiffness and damping follow motion's `visualDuration` / `bounce` (mass 1).
 * `duration` is the time until it settles (ms).
 */
export function springEasing(spring: { bounce: number; visualDuration: number }): { easing: string; duration: number } {
  const root = (2 * Math.PI) / (spring.visualDuration * 1.2);
  const stiffness = root * root;
  const damping = 2 * Math.min(1, Math.max(0.05, 1 - spring.bounce)) * Math.sqrt(stiffness);
  let x = 0, v = 0;
  const dt = 1 / 120;
  const pts: number[] = [0];
  for (let i = 1; i < 120 * 2; i++) {
    const a = stiffness * (1 - x) - damping * v;
    v += a * dt;
    x += v * dt;
    pts.push(x);
    if (i > 12 && Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
  }
  pts[pts.length - 1] = 1;
  return { easing: `linear(${pts.map((p) => p.toFixed(4)).join(", ")})`, duration: Math.round((pts.length - 1) * dt * 1000) };
}

/* ---------- a button morphs into a sheet (shared-element style) ---------- */

const origins = new Map<string, Element>();

/** Buttons about to play the big `gulp`. The small absorb wobble of the exit motion is skipped for them. */
const gulping = new WeakSet<Element>();
export function isGulping(el: Element): boolean {
  return gulping.has(el);
}

/**
 * The origin button "swallows" the sheet to say something was saved: after `delay` (when the sheet has shrunk
 * back into it) it squashes wide, stretches tall, and settles. No-op with reduced motion.
 * Call only when something was actually committed (not on plain close or cancel).
 */
// Default delay: until the exit motion (exit-motion's morphBack) lands on the button (the SPRING_LARGE duration).
export function gulp(key: string, delay = springEasing(SPRING_LARGE).duration): void {
  if (motionReduced()) return;
  const el0 = origins.get(key);
  if (el0) gulping.add(el0);
  window.setTimeout(() => {
    const el = origins.get(key) as HTMLElement | undefined;
    if (el0) gulping.delete(el0);
    if (!el || !el.isConnected || typeof el.animate !== "function") return;
    el.animate(
      [
        { scale: "1 1" },
        { scale: "1.16 0.88", offset: 0.28 },
        { scale: "0.95 1.06", offset: 0.58 },
        { scale: "1.02 0.99", offset: 0.8 },
        { scale: "1 1" },
      ],
      { duration: 520, easing: "ease-out" },
    );
  }, delay);
}

/** Register a named morph origin (call from a ref callback; null on unmount). */
export function registerMorphOrigin(key: string, el: Element | null) {
  if (el) origins.set(key, el);
  else origins.delete(key);
}

/**
 * Grow `el` (a sheet surface) from the registered button's position and size into its current shape
 * (`reverse` shrinks it back). Animates the individual `translate` / `scale` properties so it does not fight
 * `transform`-driven drag physics. Returns null when it cannot animate (no origin, reduced motion).
 */
export function morph(key: string, el: HTMLElement, opts: { reverse?: boolean; radius?: number } = {}): Animation | null {
  const origin = origins.get(key);
  if (!origin || !origin.isConnected) return null;
  return morphFromRect(origin.getBoundingClientRect(), el, opts);
}

/**
 * The body of `morph`, taking the origin as a screen rect (for things not registered by name, like the button
 * or row just pressed; see `pressedRect`). Corners go from half the origin's height (max 22px) to the final radius.
 */
export function morphFromRect(
  a: { left: number; top: number; width: number; height: number },
  el: HTMLElement,
  opts: {
    reverse?: boolean;
    /** Final corner radius: a number for all four, or [top-left, top-right, bottom-right, bottom-left]. */
    radius?: number | readonly [number, number, number, number];
    fadeOut?: boolean;
    /** Delay before content appears (ms, default 110). Shorten for shapes with similar height (button to capsule). */
    contentDelay?: number;
  } = {},
): Animation | null {
  if (motionReduced() || typeof el.animate !== "function") return null;
  const b = el.getBoundingClientRect();
  if (!a.width || !a.height || !b.width || !b.height) return null;
  const sx = a.width / b.width, sy = a.height / b.height;
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  // Corners are written in the scaled space (separate x/y radii because the axes scale differently).
  const r = Math.min(a.height / 2, 22);
  const small = { translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}`, borderRadius: `${r / sx}px / ${r / sy}px` };
  const corners = typeof opts.radius === "object" ? opts.radius : null;
  const big = {
    translate: "0px 0px",
    scale: "1 1",
    borderRadius: corners ? corners.map((c) => `${c}px`).join(" ") : `${opts.radius ?? 32}px`,
  };
  const { easing, duration } = springEasing(SPRING_LARGE);
  const frames = opts.reverse ? [big, small] : [small, big];
  // Show content only once the surface is ~80% grown (text looks squashed while x/y scales differ).
  for (const child of Array.from(el.children)) {
    (child as HTMLElement).animate?.(
      opts.reverse ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
      opts.reverse ? { duration: 60, fill: "forwards" } : { duration: 80, delay: opts.contentDelay ?? 110, fill: "backwards" },
    );
  }
  // When shrinking back onto an unnamed origin (which is not hidden), fade the surface out in the second half.
  if (opts.reverse && opts.fadeOut) {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(duration * 0.35), delay: Math.round(duration * 0.3), fill: "forwards" });
  }
  return el.animate(frames, opts.reverse ? { duration, easing, fill: "forwards" } : { duration, easing });
}

/* ---------- grow from whatever was just pressed (sheets, modals, alerts) ---------- */

/** How fresh a press must be to count as "the press that opened this surface" (keyboard opens etc. do not). */
const PRESS_FRESH_MS = 900;
let lastPress: { el: Element; rect: DOMRect; at: number } | null = null;

/**
 * Remember the element just pressed (button, link, pressable row) and its rect. Installed once by `GlassProvider`.
 * The rect is kept because the pressed element may disappear before the surface opens (menu item "Delete" then alert).
 */
export function installPressOrigin(): () => void {
  const onDown = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.("button, a[href], [role='button'], [role='menuitem'], [role='option']");
    lastPress = el ? { el, rect: el.getBoundingClientRect(), at: performance.now() } : null;
  };
  document.addEventListener("pointerdown", onDown, true);
  return () => document.removeEventListener("pointerdown", onDown, true);
}

/**
 * Rect of the element just pressed (only within `PRESS_FRESH_MS`). Presses inside `within` do not count.
 * The returned function gives **the rect at press time on its first call** (opening) and, **on later calls
 * (closing), the current rect if the element is still on screen, else null** (never shrink into nothing).
 * Side-effect free (it is called during render; StrictMode double render must not consume it).
 */
export function pressedRect(within?: Element | null): (() => DOMRect | null) | null {
  const p = lastPress;
  if (!p || performance.now() - p.at > PRESS_FRESH_MS) return null;
  if (within && within.contains(p.el)) return null;
  let first = true;
  return () => {
    if (first) {
      first = false;
      return p.rect;
    }
    return p.el.isConnected ? p.el.getBoundingClientRect() : null;
  };
}

/** The element just pressed (only within `PRESS_FRESH_MS`). Remembered as the opener so the surface can shrink back into it. */
export function pressedElement(): Element | null {
  const p = lastPress;
  return p && performance.now() - p.at <= PRESS_FRESH_MS ? p.el : null;
}

/** A registered morph origin, if connected (to hide it, or to return focus after closing). */
export function morphOrigin(key: string): HTMLElement | null {
  const el = origins.get(key);
  return el && el.isConnected ? (el as HTMLElement) : null;
}

/** After closing a surface, if focus was lost (fell to body), return it to the morph origin button. */
export function returnFocusToOrigin(key: string | undefined) {
  if (!key || typeof document === "undefined") return;
  setTimeout(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    morphOrigin(key)?.focus({ preventScroll: true });
  }, 0);
}
