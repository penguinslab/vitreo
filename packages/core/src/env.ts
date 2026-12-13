/* What the device and the reader ask for. Read live, so a change in system settings applies without a reload. */

const isBrowser = typeof window !== 'undefined' && typeof matchMedia === 'function';
const q = (s: string): MediaQueryList | null => (isBrowser ? matchMedia(s) : null);
const calmQ = q('(prefers-reduced-motion: reduce)');
const opaqueQ = q('(prefers-reduced-transparency: reduce)');
const fineQ = q('(hover: hover) and (pointer: fine)');
const darkQ = q('(prefers-color-scheme: dark)');

export const env = {
  /** `prefers-reduced-motion: reduce`: the mesh is still, nothing drifts or wobbles, lenses arrive at full strength, no ripples. */
  get reducedMotion(): boolean { return !!calmQ?.matches; },
  /** `prefers-reduced-transparency: reduce`: no WebGL stage; the CSS fallback (opaque surfaces) is used. */
  get reducedTransparency(): boolean { return !!opaqueQ?.matches; },
  /** A mouse or trackpad (hover + fine pointer). Touch devices get a lower resolution cap and no pointer-led light. */
  get finePointer(): boolean { return !!fineQ?.matches; },
  /** The page is dark: `data-theme` on <html> wins, otherwise the system setting. */
  get dark(): boolean {
    const t = isBrowser ? document.documentElement.dataset.theme : undefined;
    return t ? t === 'dark' : !!darkQ?.matches;
  },
  /** WebGL2 is available (checked once, lazily). */
  get webgl2(): boolean {
    if (hasGl2 === undefined) {
      try { hasGl2 = isBrowser && !!document.createElement('canvas').getContext('webgl2'); } catch { hasGl2 = false; }
    }
    return hasGl2;
  },
  /** Chromium accepts `backdrop-filter: url(#svg-filter)`; other engines show the plain frosted state. */
  get chromium(): boolean {
    if (!isBrowser) return false;
    const n = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } };
    return !!n.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand)) || /Chrome\//.test(navigator.userAgent);
  },
};
let hasGl2: boolean | undefined;

/** Media query lists, for code that wants to listen for changes. */
export const media = { calm: calmQ, opaque: opaqueQ, fine: fineQ, dark: darkQ };
