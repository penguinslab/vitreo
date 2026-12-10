"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { MotionConfig, useReducedMotionConfig } from "motion/react";
import {
  COARSE_POINTER_QUERY,
  GLASS_STORAGE_KEY,
  defaultGlass,
  parseGlass,
  refractionOn,
  type GlassSettings,
} from "../engine/glass";
import { registerLens, unregisterLens, useCanvasApi } from "./lens-registry";
import { installGlassPress } from "../engine/glass-press";
import { installPressOrigin } from "../engine/motion";
import { TextProvider, type VitreoText } from "./text";

/**
 * Provides the glass settings (refraction, highlight, blur, motion, wash). **Mount once, always** (at the app root).
 *
 * - The first `data-blur` / `data-light` / `data-motion` / `data-wash` are set by the pre-paint script
 *   (`glassBootstrapScript`). After that, this is the only writer
 * - Refraction is drawn by the content stage (`GlassStage`, HTML-in-Canvas), which bends the content under the glass.
 *   Browsers without the stage get the same shapes from CSS blur and rim light
 * - Motion is reduced through motion's `MotionConfig` (the "reduced" setting or the OS preference)
 * - Installs the document-wide press physics and the "grow from what was pressed" tracker
 */

export type GlassContextValue = {
  settings: GlassSettings;
  update: <K extends keyof GlassSettings>(key: K, value: GlassSettings[K]) => void;
  /** Whether refraction is drawn now (settings x browser). The stage (GlassStage) draws it. */
  lens: boolean;
  /** Whether to draw the light under the finger and the rim highlight. */
  light: boolean;
  /** Whether the browser supports content refraction (HTML-in-Canvas). null before hydration. */
  supported: boolean | null;
  /** Touch device (decides the default blur). */
  coarse: boolean;
  ready: boolean;
};

const fallback: GlassContextValue = {
  settings: defaultGlass(false),
  update: () => {},
  lens: false,
  light: false,
  supported: null,
  coarse: false,
  ready: false,
};
const GlassContext = createContext<GlassContextValue>(fallback);

export const useGlass = () => useContext(GlassContext);

function isCoarse(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(COARSE_POINTER_QUERY).matches;
}

/* ---------- stored settings (localStorage is the source of truth, read via useSyncExternalStore) ----------
   setState inside an effect would cascade re-renders, so it is read as an external store. */
const settingSubs = new Set<() => void>();
/** The key the provider reads and writes. Set from `<GlassProvider storageKey>`; one provider per page. */
let storageKey = GLASS_STORAGE_KEY;
let settingCache: { raw: string | null; coarse: boolean; value: GlassSettings } | null = null;
function readRaw(): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
function settingsSnapshot(): GlassSettings {
  const raw = readRaw();
  const coarse = isCoarse();
  if (!settingCache || settingCache.raw !== raw || settingCache.coarse !== coarse) {
    settingCache = { raw, coarse, value: parseGlass(raw, coarse) };
  }
  return settingCache.value;
}
const SERVER_SETTINGS = defaultGlass(false);
function subscribeSettings(f: () => void) {
  settingSubs.add(f);
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey) f();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    settingSubs.delete(f);
    window.removeEventListener("storage", onStorage);
  };
}
const noopSubscribe = () => () => {};

const REDUCED_TRANSPARENCY_QUERY = "(prefers-reduced-transparency: reduce)";
function readReducedTransparency(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(REDUCED_TRANSPARENCY_QUERY).matches;
}
function subscribeReducedTransparency(f: () => void) {
  if (!window.matchMedia) return () => {};
  const m = window.matchMedia(REDUCED_TRANSPARENCY_QUERY);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
}

export function GlassProvider({
  children,
  storageKey: key = GLASS_STORAGE_KEY,
  text,
}: {
  children: ReactNode;
  /** Default text of the components (e.g. `jaText`). Same as wrapping the app in `<TextProvider text>`. */
  text?: Partial<VitreoText>;
  /**
   * localStorage key for the settings. Pass the same key to `glassBootstrapScript(key)` so the first paint matches.
   * Use it to keep settings an app saved under its own key before it moved to vitreo.
   */
  storageKey?: string;
}) {
  // Assigned during render, before the external store below is read.
  if (storageKey !== key) {
    storageKey = key;
    settingCache = null;
  }
  const settings = useSyncExternalStore(subscribeSettings, settingsSnapshot, () => SERVER_SETTINGS);
  // false on the server and during hydration (stored value not read yet)
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const coarse = useSyncExternalStore(noopSubscribe, isCoarse, () => false);
  const api = useCanvasApi();
  const supported = ready ? api !== null : null;
  // OS "reduce transparency": CSS drops blur, so the stage also stops refraction and blur.
  const lessTransparency = useSyncExternalStore(subscribeReducedTransparency, readReducedTransparency, () => false);

  useEffect(() => {
    if (!ready) return;
    const r = document.documentElement;
    // 0 = "none" (CSS switches to the dense fill). Strength is --glass-blur in px (same value the stage uses).
    r.setAttribute("data-blur", settings.blur > 0 ? "on" : "none");
    r.style.setProperty("--glass-blur", `${settings.blur}px`);
    r.setAttribute("data-light", settings.light);
    r.setAttribute("data-motion", settings.motion);
    r.setAttribute("data-wash", settings.wash);
  }, [ready, settings]);

  // Pressed glass swells and stretches. Reduced motion is checked on every press.
  useEffect(() => installGlassPress(), []);
  // Remember what was pressed so sheets, modals and alerts can grow from it.
  useEffect(() => installPressOrigin(), []);

  const update = useCallback<GlassContextValue["update"]>((key, value) => {
    const next = { ...settingsSnapshot(), [key]: value };
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* storage unavailable (private browsing etc.): settings stay as they are */
    }
    settingSubs.forEach((f) => f());
  }, []);

  const value = useMemo<GlassContextValue>(
    () => ({
      settings,
      update,
      lens: ready && refractionOn(settings, !!supported, lessTransparency),
      light: settings.light === "on",
      supported,
      coarse,
      ready,
    }),
    [settings, update, ready, supported, coarse, lessTransparency],
  );

  return (
    <GlassContext.Provider value={value}>
      <MotionConfig reducedMotion={settings.motion === "reduced" ? "always" : "user"}>
        <TextProvider text={text}>{children}</TextProvider>
      </MotionConfig>
    </GlassContext.Provider>
  );
}

/**
 * Register the ref's element as glass drawn by the stage. `enabled` is the caller's condition (open, pressed, ...).
 * Only elements **outside** the stage are refracted (elements inside would bend their own text).
 */
export function useLens(
  ref: RefObject<Element | null>,
  opts: { enabled?: boolean; ready?: boolean; frost?: number } = {},
) {
  const { lens, light, settings } = useGlass();
  // Frost defaults to the blur setting (0..24px, same as CSS --glass-blur). Callers may choose their own.
  const { enabled = true, ready = true, frost = settings.blur } = opts;
  const on = lens && enabled && ready;
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    registerLens(el, { frost, light });
    return () => unregisterLens(el);
  }, [on, frost, light, ref]);
}

/** Make the element a lens only while pressed (Liquid Glass controls become glass only while touched). */
export function usePressLens(ref: RefObject<Element | null>, pressed: boolean, frost = 1) {
  useLens(ref, { enabled: pressed, frost });
}

/**
 * Long-press lens: for the toggle knob and the segmented pill only, how long (ms) to hold before it becomes a lens.
 * As a lens it swells and magnifies the label below (CSS; works with or without the stage).
 */
export const LONG_PRESS_MS = 400;

/**
 * `performance.now()` when `active` has lasted `LONG_PRESS_MS`; null before that and after release.
 * **No long-press lens with reduced motion** (all touch-feedback motion stops).
 */
export function useLongPress(active: boolean): number | null {
  const reduced = useReducedMotionConfig();
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(() => setSince(performance.now()), LONG_PRESS_MS);
    return () => {
      window.clearTimeout(t);
      // Clear on release (so the next press does not start magnified from a stale timestamp).
      setSince(null);
    };
  }, [active]);
  return active && !reduced ? since : null;
}

/** Put the light under the finger (writes CSS variables only; React does not re-render). */
export function lightHandlers(enabled: boolean) {
  if (!enabled) return {};
  const set = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--lx", `${((e.clientX - r.left) / r.width) * 100}%`);
    e.currentTarget.style.setProperty("--ly", `${((e.clientY - r.top) / r.height) * 100}%`);
    e.currentTarget.style.setProperty("--lo", "1");
  };
  return {
    onPointerMove: set,
    onPointerDown: set,
    onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => e.currentTarget.style.setProperty("--lo", "0"),
  };
}
