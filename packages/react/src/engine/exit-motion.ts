/**
 * How surfaces (sheets, modals, detail panels, centred alerts) leave, following the Liquid Glass close behaviour.
 *
 * - Surfaces opened from a button: **shrink back into that button**. In the second half the glass loses blur and
 *   saturation, not just opacity (Liquid Glass "materializes in and out by changing how it bends light" rather than
 *   fading). The button wobbles once as it re-absorbs the surface
 * - No visible button: bottom sheets slide down; centred surfaces shrink slightly in place while the glass dissolves
 * - Detail panels: go back the way they came (slide right 40px and fade)
 * - The motion does not change with the outcome (save / close / delete)
 *
 * ## Mechanism (callers are untouched)
 *
 * The caller closes a surface by unmounting it, so the surface only knows the moment it leaves. Just before it
 * unmounts (layout effect cleanup) it clones its own DOM into `document.body` and **animates the clone**.
 * Every close path (inner button, backdrop, Esc, setState after save) gets the same motion.
 *
 * - The clone is inert (`inert`, `pointer-events: none`) and removed when done
 * - Surfaces already off-screen (flung away, slid out) are not cloned
 * - No-op with reduced motion
 */
import { isGulping, motionReduced, springEasing, SPRING_LARGE } from "./motion";

function visibleShare(el: Element): number {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return 0;
  const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
  const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
  return (w * h) / (r.width * r.height);
}

/** Whether the landing target (the opener) is visible right now. */
function landable(el: Element | null | undefined): el is HTMLElement {
  return !!el && el.isConnected && visibleShare(el) > 0.5;
}

/** Clone for the exit. Copies input values too (`cloneNode` does not copy typed text). */
function cloneForExit(root: HTMLElement): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement;
  const src = root.querySelectorAll("input, textarea, select");
  const dst = clone.querySelectorAll("input, textarea, select");
  src.forEach((s, i) => {
    const d = dst[i] as HTMLInputElement | undefined;
    if (d && "value" in s) d.value = (s as HTMLInputElement).value;
  });
  clone.setAttribute("inert", "");
  clone.setAttribute("aria-hidden", "true");
  clone.removeAttribute("role");
  clone.removeAttribute("id");
  clone.style.pointerEvents = "none";
  // The stage does not draw clones. Keeping the marker would leave CSS blur disabled (`[data-lens-on]`) so it could not dissolve.
  for (const n of [clone, ...Array.from(clone.querySelectorAll("[data-lens-on]"))]) n.removeAttribute("data-lens-on");
  clone.dataset.exitGhost = "";
  return clone;
}

function playOn(el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<void> {
  const a = (el as HTMLElement | null)?.animate?.(frames, { fill: "forwards", ...opts });
  return a ? a.finished.then(() => undefined, () => undefined) : Promise.resolve();
}

/** From the current glass (backdrop-filter) to no blur and no saturation (dematerialize). */
export function dematerializeFrames(backdrop: string | null | undefined): [Keyframe, Keyframe] {
  const from = backdrop && backdrop !== "none" ? backdrop : "blur(0px) saturate(1)";
  return [{ backdropFilter: from }, { backdropFilter: "blur(0px) saturate(1)" }];
}

/** Fade the content (text) first so only the surface shape shrinks (text looks squashed while x/y scales differ). */
function fadeContent(surface: HTMLElement, ms = 70): void {
  for (const c of Array.from(surface.children)) void playOn(c, [{ opacity: 1 }, { opacity: 0 }], { duration: ms });
}

/**
 * Shrink back into the opener. The fill changes in three steps:
 * 1. First half: from the dense sheet fill to the thinner floating-glass fill (`--glass-fill`), so the blur shows through
 * 2. Second half: lose blur and saturation (dematerialize)
 * 3. Just before landing: blend the fill toward the opener's background (an accent button gets accent)
 */
async function morphBack(surface: HTMLElement, target: HTMLElement): Promise<void> {
  const a = target.getBoundingClientRect();
  const b = surface.getBoundingClientRect();
  const sx = a.width / b.width, sy = a.height / b.height;
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  // Land with the opener's corner radius (a round button becomes a circle). 22px if unreadable; never above half height.
  const tr = parseFloat(getComputedStyle(target).borderTopLeftRadius);
  const r = Math.min(Number.isFinite(tr) && tr > 0 ? tr : 22, a.height / 2);
  const { easing, duration } = springEasing(SPRING_LARGE);
  fadeContent(surface);
  const cs = getComputedStyle(surface);
  const [g0, g1] = dematerializeFrames(cs.backdropFilter);
  const tb = getComputedStyle(target).backgroundColor;
  // Transparent opener (alpha 0): land with the floating glass fill.
  const clear = !tb || tb === "transparent" || /[,/]\s*0\)$/.test(tb);
  const landBg = clear ? "var(--glass-fill)" : tb;
  void playOn(surface, [
    { ...g0, backgroundColor: cs.backgroundColor, opacity: 1 },
    { ...g0, backgroundColor: "var(--glass-fill)", opacity: 1, offset: 0.35 },
    { ...g1, backgroundColor: landBg, opacity: 0.9, offset: 0.8 },
    { ...g1, backgroundColor: landBg, opacity: 0 },
  ], { duration, easing: "linear" });
  await playOn(surface, [
    { translate: "0px 0px", scale: "1 1", borderRadius: getComputedStyle(surface).borderRadius },
    { translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}`, borderRadius: `${r / sx}px / ${r / sy}px` },
  ], { duration, easing });
}

/** The opener re-absorbs the surface with one small wobble. The big wobble is reserved for commits (`gulp`). */
function absorb(target: HTMLElement): void {
  if (isGulping(target)) return;
  void playOn(target, [{ scale: "1 1" }, { scale: "1.06 0.95", offset: 0.35 }, { scale: "1 1" }], { duration: 320, easing: "ease-out", fill: "none" });
}

/** Bottom sheet with no visible opener: slide down. */
function slideDown(surface: HTMLElement): Promise<void> {
  const h = surface.getBoundingClientRect().height;
  return playOn(surface, [{ translate: "0px 0px" }, { translate: `0px ${h + 24}px` }], { ...springEasing(SPRING_LARGE) });
}

/** Centred surface with no visible opener: shrink slightly in place while the glass dissolves. */
function dematerialize(surface: HTMLElement): Promise<void> {
  fadeContent(surface, 90);
  const [g0, g1] = dematerializeFrames(getComputedStyle(surface).backdropFilter);
  return playOn(surface, [{ ...g0, scale: "1", opacity: 1 }, { ...g1, scale: "0.94", opacity: 0 }], { duration: 200, easing: "cubic-bezier(.4,0,1,1)" });
}

/** Desktop detail panel: back 40px to the right while fading (the reverse of its entrance). */
function panelBack(surface: HTMLElement): Promise<void> {
  return playOn(surface, [{ translate: "0px 0px", opacity: 1 }, { translate: "40px 0px", opacity: 0 }], { duration: 180, easing: "cubic-bezier(.4,0,1,1)" });
}

export interface ExitOptions {
  /** Surface kind. `detail` is a detail panel; the others open from a button. */
  kind: "surface" | "detail" | "alert";
  /** Where to land (the button pressed to open it). Read just before unmount. */
  origin?: () => Element | null;
  /** Checked after cloning, before animating. true = do not animate (replaced by a surface of the same kind, etc.). */
  skip?: () => boolean;
}

/**
 * Clone the surface DOM (outer wrapper included) and play the exit on the clone. Call right before unmount
 * (`useExitGhost`). Inside the wrapper, `[data-exit-surface]` is the moving surface (value `sheet` for bottom sheets)
 * and `[data-exit-scrim]` is the backdrop (otherwise the wrapper's background is faded).
 *
 * Cloning is synchronous (needs the DOM before it goes); animating happens in the next microtask. If the original is
 * still connected by then (dev StrictMode remount), the clone is discarded.
 */
export function playExit(root: HTMLElement, opts: ExitOptions): void {
  if (typeof document === "undefined" || motionReduced() || !root.isConnected) return;
  const surface0 = (root.querySelector("[data-exit-surface]") as HTMLElement | null) ?? root;
  // Already off-screen (flung, slid out): do not clone.
  if (visibleShare(surface0) < 0.3) return;
  const sheet = surface0.getAttribute("data-exit-surface") === "sheet";
  const clone = cloneForExit(root);
  document.body.appendChild(clone);
  const scrim0 = root.querySelector("[data-exit-scrim]");
  const scrimOpacity = scrim0 ? getComputedStyle(scrim0).opacity : "1";
  const target0 = opts.origin?.() ?? null;
  queueMicrotask(() => {
    if (root.isConnected || opts.skip?.()) {
      clone.remove();
      return;
    }
    const surface = (clone.querySelector("[data-exit-surface]") as HTMLElement | null) ?? clone;
    const scrim = clone.querySelector("[data-exit-scrim]");
    if (scrim) void playOn(scrim, [{ opacity: scrimOpacity }, { opacity: 0 }], { duration: 220, easing: "linear" });
    else if (surface !== clone) void playOn(clone, [{}, { backgroundColor: "transparent" }], { duration: 220 });
    let run: Promise<void>;
    // The opener lived inside a surface removed in the same commit (e.g. "Delete" inside a detail panel): it is gone, so fall back.
    if (opts.kind === "detail") run = panelBack(surface);
    else if (landable(target0)) {
      const t = target0;
      run = morphBack(surface, t).then(() => absorb(t));
    } else run = sheet ? slideDown(surface) : dematerialize(surface);
    void run.then(() => clone.remove());
  });
}
