import { useSyncExternalStore } from "react";
import { detectCanvasApi, type CanvasApi } from "../engine/glass-canvas";

/**
 * Lenses registered for the stage (`useLens` in GlassProvider writes here; `GlassStage` reads).
 * Kept in its own module so the provider and the stage do not import each other.
 */

/** frost: inner blur (CSS px). light: whether to draw the rim light (the "highlight" setting). */
export type LensEntry = { frost: number; light: boolean };
export const lenses = new Map<Element, LensEntry>();
/** When each lens was registered. Refraction ramps up from here (materialize). Re-registering after a settings change keeps the time. */
export const bornAt = new Map<Element, number>();
let stageKick: (() => void) | null = null;

/** The mounted stage sets its wake-up function here (null when it unmounts). */
export function setStageKick(fn: (() => void) | null, only?: () => void) {
  if (fn === null && only && stageKick !== only) return;
  stageKick = fn;
}

export function registerLens(el: Element, entry: LensEntry) {
  if (!lenses.has(el)) bornAt.set(el, performance.now());
  lenses.set(el, entry);
  stageKick?.();
}
export function unregisterLens(el: Element) {
  lenses.delete(el);
  // A settings change (blur, highlight) unregisters and re-registers in the same render; keep the time then (no re-ramp).
  queueMicrotask(() => {
    if (!lenses.has(el)) bornAt.delete(el);
  });
  el.removeAttribute("data-lens-on");
  stageKick?.();
}

let apiMemo: CanvasApi | null | undefined;
function api(): CanvasApi | null {
  if (apiMemo === undefined) apiMemo = detectCanvasApi();
  return apiMemo;
}
const noop = () => () => {};
/** Whether this browser has the stage API (null during SSR and hydration). */
export function useCanvasApi(): CanvasApi | null {
  return useSyncExternalStore(noop, api, () => null);
}
