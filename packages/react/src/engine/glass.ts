/**
 * Glass appearance settings (refraction, highlight, blur, motion, wash) and how they resolve.
 *
 * Theme decides colour, skin decides size; these settings decide **how much glass to draw**.
 * Cost (GPU load) is driven mostly by refraction and blur strength, and the right value depends on
 * the device, so settings are stored per device (localStorage, never sent to a server).
 *
 * Defaults depend on the device: touch devices get a softer blur (10px). Refraction defaults to
 * "auto": browsers with the stage (HTML-in-Canvas) draw it on touch devices too, because the stage
 * only re-renders when content changes.
 *
 * Only three things touch the DOM: `<html data-blur data-light data-motion data-wash>` and the
 * `--glass-blur` custom property. Refraction cannot be drawn in CSS (content goes onto a canvas
 * stage), so it is not an attribute; React reads `refractionOn()` instead.
 */

export type Refraction = "auto" | "on" | "off";
export type GlassLight = "on" | "off";
/** Blur strength in CSS px (integer, 0..`BLUR_MAX`). 0 means "none": no stage, only a dense translucent fill (cheapest). */
export type GlassBlur = number;
export type GlassMotion = "full" | "reduced";
/** Soft colour wash behind the glass. Without it there is nothing for the glass to bend or show through. */
export type GlassWash = "on" | "off";

export interface GlassSettings {
  refraction: Refraction;
  light: GlassLight;
  blur: GlassBlur;
  motion: GlassMotion;
  wash: GlassWash;
}

/** localStorage key. Per device, never sent to a server. */
export const GLASS_STORAGE_KEY = "vitreo:glass";

/** Media query for touch devices. Shared by the bootstrap script and React. */
export const COARSE_POINTER_QUERY = "(pointer: coarse)";

export const REFRACTIONS: readonly Refraction[] = ["auto", "on", "off"] as const;
export const GLASS_LIGHTS: readonly GlassLight[] = ["on", "off"] as const;
/** Maximum blur (px). Same as the legacy "strong" step. */
export const BLUR_MAX = 24;
/** Default blur on touch devices (px). Same as the legacy "soft" step. */
export const BLUR_SOFT = 10;
/** Legacy three-step stored values, mapped to px so old saved settings keep working. */
export const LEGACY_BLUR: Record<string, number> = { strong: BLUR_MAX, soft: BLUR_SOFT, none: 0 };
export const GLASS_MOTIONS: readonly GlassMotion[] = ["full", "reduced"] as const;
export const GLASS_WASHES: readonly GlassWash[] = ["on", "off"] as const;

export const REFRACTION_LABELS: Record<Refraction, string> = { auto: "Auto", on: "On", off: "Off" };
export const GLASS_LIGHT_LABELS: Record<GlassLight, string> = { on: "On", off: "Off" };
export const GLASS_MOTION_LABELS: Record<GlassMotion, string> = { full: "Full", reduced: "Reduced" };
export const GLASS_WASH_LABELS: Record<GlassWash, string> = { on: "Colour wash", off: "Plain" };

export function defaultGlass(coarse: boolean): GlassSettings {
  return { refraction: "auto", light: "on", blur: coarse ? BLUR_SOFT : BLUR_MAX, motion: "full", wash: "on" };
}

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback;

/** Read a stored blur: clamp and round numbers, map legacy names, otherwise fall back. */
export function parseBlur(v: unknown, fallback: number): number {
  if (typeof v === "number" && Number.isFinite(v)) return Math.min(BLUR_MAX, Math.max(0, Math.round(v)));
  if (typeof v === "string" && Object.prototype.hasOwnProperty.call(LEGACY_BLUR, v)) return LEGACY_BLUR[v];
  return fallback;
}

/** Parse a stored value (JSON string, possibly broken), filling missing fields with defaults. */
export function parseGlass(raw: string | null, coarse: boolean): GlassSettings {
  const d = defaultGlass(coarse);
  let o: Record<string, unknown> = {};
  try {
    const v = raw ? JSON.parse(raw) : {};
    if (v && typeof v === "object" && !Array.isArray(v)) o = v as Record<string, unknown>;
  } catch {
    /* broken value: use defaults */
  }
  return {
    refraction: pick(REFRACTIONS, o.refraction, d.refraction),
    light: pick(GLASS_LIGHTS, o.light, d.light),
    blur: parseBlur(o.blur, d.blur),
    motion: pick(GLASS_MOTIONS, o.motion, d.motion),
    wash: pick(GLASS_WASHES, o.wash, d.wash),
  };
}

/**
 * Whether to draw refraction. Never with blur 0 (refraction sits on top of blur).
 * `supported` = the browser has HTML-in-Canvas. "auto" and "on" give the same answer
 * (the distinction is kept for compatibility with stored settings).
 */
export function refractionOn(s: GlassSettings, supported: boolean, lessTransparency = false): boolean {
  // "Reduce transparency" turns it off (CSS also drops blur and frosts the surfaces).
  return supported && !lessTransparency && s.refraction !== "off" && s.blur > 0;
}

/**
 * Script that sets `<html data-blur data-light data-motion data-wash>` and `--glass-blur`
 * **before first paint**. `data-blur` is `none` for 0, otherwise `on`; the strength is `--glass-blur`.
 * Keep it in its own `<script>` so a failure elsewhere cannot block it.
 * Must give the same answer as `parseGlass` (tests evaluate the generated string to check).
 */
export function glassBootstrapScript(storageKey: string = GLASS_STORAGE_KEY): string {
  const q = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  return (
    `(function(){var r=document.documentElement;` +
    `function p(l,v,f){return l.indexOf(v)>=0?v:f}` +
    `var c=false;try{c=window.matchMedia(${q(COARSE_POINTER_QUERY)}).matches}catch(e){}` +
    `var o={};try{var v=JSON.parse(localStorage.getItem(${q(storageKey)})||"{}");if(v&&typeof v==="object"&&!Array.isArray(v))o=v}catch(e){}` +
    `var L=${q(LEGACY_BLUR)},b=o.blur,d=c?${BLUR_SOFT}:${BLUR_MAX};` +
    `b=typeof b==="number"&&isFinite(b)?Math.min(${BLUR_MAX},Math.max(0,Math.round(b))):typeof b==="string"&&Object.prototype.hasOwnProperty.call(L,b)?L[b]:d;` +
    `r.setAttribute("data-blur",b>0?"on":"none");r.style.setProperty("--glass-blur",b+"px");` +
    `r.setAttribute("data-light",p(${q(GLASS_LIGHTS)},o.light,"on"));` +
    `r.setAttribute("data-motion",p(${q(GLASS_MOTIONS)},o.motion,"full"));` +
    `r.setAttribute("data-wash",p(${q(GLASS_WASHES)},o.wash,"on"));` +
    `})()`
  );
}
