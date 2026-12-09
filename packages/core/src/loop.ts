/* The one animation loop shared by every stage and helper. It runs only while something moves:
   a ticker reports activity, a kick() window is open, a stage's lenses changed, a ripple or the
   materialize ramp is under way. With nothing moving it stops; a stage whose only motion is the
   slow mesh drift is redrawn at `driftFps` (20) from a timer instead of every frame. */

import { env, media } from './env';
import { STEP_MS, fixedSteps } from './math';

export interface TickInfo {
  /** rAF timestamp, ms */
  now: number;
  /** fixed 1/60s steps to advance this frame (0 to 2) */
  steps: number;
  /** fraction of a step left in the accumulator, for drawing between steps */
  alpha: number;
}
/** Called once per frame before stages draw. Return true while it still has motion to play. */
export type Ticker = (t: TickInfo) => boolean | void;

/** What a stage needs from the loop this frame. */
export type StageDemand = 'full' | 'drift' | 'idle';
export interface LoopClient {
  frame(now: number, mode: 'full' | 'drift'): StageDemand;
  invalidate(texture?: boolean): void;
}

const tickers = new Set<Ticker>();
const clients = new Set<LoopClient>();
let raf = 0, timer: ReturnType<typeof setTimeout> | 0 = 0, running = false, mode: 'full' | 'drift' = 'full';
let lastT = 0, acc = 0, animUntil = 0, slow = 0, seen = 0, born = 0, prevFull = false;

/** Time origin for the shader clock (seconds since this module loaded). */
export const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
/** Load level: 0 normal, 1 moving stages draw every second frame, 2 also resolution x0.8. */
export const load = { level: 0 };
/** Bumped when fonts or theme change, so stages repaint their ink texture. */
export const epoch = { n: 0 };
/** Light direction before normalisation (shader normalises). */
export const light = { x: -0.45, y: -1 };
const lightBase = { x: -0.45, y: -1 };
const lightSources = new Map<string, [number, number]>();

/** Frames counted by the loop (for measuring idle cost). */
export const stats = { frames: 0 };

function frame(now: number) {
  raf = 0;
  stats.frames++;
  const dt = now - lastT; lastT = now;
  const fs = fixedSteps(acc, dt); acc = fs.acc;
  if (mode === 'full' && prevFull && now - born > 2500 && dt < 1000 && load.level < 2) {
    slow += dt;
    if (++seen >= 45) { if (slow / seen > 25) { load.level++; born = now - 1500; } slow = seen = 0; }
  }
  let active = now < animUntil, drift = false;
  const info: TickInfo = { now, steps: fs.steps, alpha: acc / STEP_MS };
  for (const t of tickers) {
    try { if (t(info)) active = true; } catch (err) { console.error(err); }
  }
  for (const c of clients) {
    const d = c.frame(now, mode);
    if (d === 'full') active = true; else if (d === 'drift') drift = true;
  }
  prevFull = mode === 'full';
  if (active) { mode = 'full'; raf = requestAnimationFrame(frame); }
  else if (drift) { mode = 'drift'; timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(frame); }, 1000 / Math.max(1, globalOpts.driftFps)); }
  else { running = false; mode = 'full'; }
}

/** Make sure a frame is coming. Cheap to call often. */
export function wake(): void {
  if (typeof requestAnimationFrame === 'undefined') return;
  if (timer) { clearTimeout(timer); timer = 0; mode = 'full'; raf = requestAnimationFrame(frame); return; }
  if (running) return;
  running = true; mode = 'full'; prevFull = false; lastT = performance.now();
  if (!born) born = lastT;
  raf = requestAnimationFrame(frame);
}

/** Keep the loop at full rate for `ms` (default 600) — call it when you start a CSS transition on a lens. */
export function kick(ms = 600): void {
  animUntil = Math.max(animUntil, performance.now() + ms);
  wake();
}

/** Run `fn` every frame while the loop runs. Returns an unsubscribe function. */
export function onTick(fn: Ticker): () => void {
  tickers.add(fn); wake();
  return () => { tickers.delete(fn); };
}

/** Is the loop scheduled right now? */
export function isRunning(): boolean { return running; }

function updateLight() {
  let x = lightBase.x, y = lightBase.y;
  for (const [sx, sy] of lightSources.values()) { x += sx; y += sy; }
  if (x !== light.x || y !== light.y) { light.x = x; light.y = y; wake(); }
}
/**
 * Add a named offset to the light direction of every stage (base is (-0.45, -1), up and to the left).
 * The stage registers `pointer` and `scroll` itself; pass (0, 0) to clear a source.
 */
export function setLightSource(name: string, x: number, y: number): void {
  if (!x && !y) lightSources.delete(name); else lightSources.set(name, [x, y]);
  updateLight();
}

export interface GlobalOptions {
  /** rim light leans with the pointer position (fine pointers only). Default true. */
  lightFollowsPointer?: boolean;
  /** rim light leans with the scroll position, a slow sine over about 620px. Default true. */
  lightFollowsScroll?: boolean;
  /** frames a second for a stage whose only motion is the mesh drift (default 20, a third of 60Hz) */
  driftFps?: number;
}
const globalOpts: Required<GlobalOptions> = { lightFollowsPointer: true, lightFollowsScroll: true, driftFps: 20 };
/** Change engine-wide behaviour. */
export function configure(o: GlobalOptions): void {
  Object.assign(globalOpts, o);
  if (!globalOpts.lightFollowsPointer) setLightSource('pointer', 0, 0);
  if (!globalOpts.lightFollowsScroll) setLightSource('scroll', 0, 0);
  else onScroll();
}

function onScroll() { if (globalOpts.lightFollowsScroll) setLightSource('scroll', Math.sin(scrollY / 620) * 0.5, 0); }
function invalidateAll(texture = true) { epoch.n++; for (const c of clients) c.invalidate(texture); wake(); }

let installed = false;
function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  addEventListener('pointermove', (ev) => {
    if (!globalOpts.lightFollowsPointer || !env.finePointer) return;
    setLightSource('pointer', (ev.clientX / innerWidth - 0.5) * 1.1, (ev.clientY / innerHeight - 0.5) * 0.5);
  }, { passive: true });
  let pending = false;
  addEventListener('scroll', () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; onScroll(); }); }, { passive: true });
  onScroll();
  media.dark?.addEventListener('change', () => invalidateAll());
  media.calm?.addEventListener('change', () => invalidateAll(false));
  new MutationObserver(() => invalidateAll()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
  const fonts = document.fonts;
  if (fonts) {
    fonts.ready.then(() => invalidateAll());
    fonts.addEventListener?.('loadingdone', () => invalidateAll());
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}

/** Register a stage with the loop (internal). */
export function addClient(c: LoopClient): () => void {
  install(); clients.add(c); wake();
  return () => { clients.delete(c); };
}

/** Repaint every stage's ink (after a language change or a layout change outside a stage). */
export function invalidateStages(): void { invalidateAll(); }
