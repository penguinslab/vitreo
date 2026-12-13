/* Pure maths shared by the shader, the stage and the helpers. No DOM here, so it can be unit-tested. */

/** Default spring of every glass motion: stiffness 210, damping 13 (underdamped, settles in about 0.6s). */
export const SPRING = { stiffness: 210, damping: 13 } as const;

/** Fixed simulation step: motion advances in 1/60s steps whatever the display's rate. */
export const STEP_MS = 1000 / 60;

export interface SpringOptions {
  stiffness?: number;
  damping?: number;
  /** step in seconds (default 1/60) */
  dt?: number;
}

/**
 * One semi-implicit Euler step of a damped spring toward `target`.
 * Returns the new position and velocity.
 */
export function springStep(x: number, v: number, target: number, o: SpringOptions = {}): [number, number] {
  const k = o.stiffness ?? SPRING.stiffness, c = o.damping ?? SPRING.damping, dt = o.dt ?? 1 / 60;
  const nv = v + ((target - x) * k - v * c) * dt;
  return [x + nv * dt, nv];
}

/** Polynomial smooth minimum (the GLSL `smin`): two distances closer than `k` grow a bridge. */
export function smoothMin(a: number, b: number, k: number): number {
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/** Signed distance from point (px, py) to a rounded box centred at the origin with half-size (bx, by) and corner radius r. */
export function sdRoundBox(px: number, py: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

export interface LensParams {
  /** width of the bending band at the rim, px */
  bevel: number;
  /** how far the picture is pushed at the very rim, px */
  refraction: number;
}

/**
 * Lens settings from a lens's size: bevel = min(22px, short side / 2.6) times a per-lens factor
 * (1 for cards, 1.4 to 1.6 for ornaments), never more than half the short side; refraction = bevel * 1.25.
 */
export function lensParams(width: number, height: number, bevelFactor = 1): LensParams {
  const short = Math.min(width, height);
  const bevel = Math.min(22 * bevelFactor, (short / 2.6) * bevelFactor, short / 2);
  return { bevel, refraction: bevel * 1.25 };
}

/** Corner radius in px from a computed `border-top-left-radius` (handles `%`). */
export function cornerRadius(css: string, width: number, height: number): number {
  const short = Math.min(width, height);
  return css.indexOf('%') > 0 ? (parseFloat(css) / 100) * short : parseFloat(css) || 0;
}

/**
 * Jelly stretch target from recent drag motion: the piece lengthens along the drag (up to about 1.5x)
 * and thins on the other axis.
 */
export function jellyTarget(dx: number, dy: number, stretch = 0.008, squash = 0.004, maxDelta = 60): [number, number] {
  const ax = Math.min(Math.abs(dx), maxDelta), ay = Math.min(Math.abs(dy), maxDelta);
  return [1 + ax * stretch - ay * squash, 1 + ay * stretch - ax * squash];
}

export interface TossOptions {
  /** seconds in which the speed falls to 37% (default 0.55) */
  friction?: number;
  /** share of the speed kept when it bounces off an end (default 0.62) */
  bounce?: number;
  /** step in seconds (default 1/60) */
  dt?: number;
}

/**
 * One step of a thrown piece along one axis: it slides, slows down, and bounces between `lo` and `hi`.
 * Returns the new position, the new velocity (units per second) and the speed of the hit (0 = none).
 */
export function tossStep(x: number, v: number, lo: number, hi: number, o: TossOptions = {}): [number, number, number] {
  const dt = o.dt ?? 1 / 60, nv = v * Math.exp(-dt / (o.friction ?? 0.55)), nx = x + nv * dt;
  if ((nx < lo && nv < 0) || (nx > hi && nv > 0)) return [Math.max(lo, Math.min(hi, nx)), -nv * (o.bounce ?? 0.62), Math.abs(nv)];
  return [nx, nv, 0];
}

/** Ease-out cubic used when lenses materialize (refraction strength 0 -> 1 over 0.9s). */
export function materialize(elapsedMs: number, durationMs = 900): number {
  const u = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return 1 - Math.pow(1 - u, 3);
}

/** Fixed-step accumulator: how many 1/60s steps to run for a frame of `dt` ms (at most `maxSteps`). */
export function fixedSteps(acc: number, dt: number, maxSteps = 2, step = STEP_MS): { steps: number; acc: number } {
  if (Math.abs(dt - step) < 2.5) dt = step;
  let a = Math.min(acc + Math.max(0, dt), step * maxSteps);
  const n = Math.floor(a / step);
  a -= n * step;
  return { steps: n, acc: a };
}
