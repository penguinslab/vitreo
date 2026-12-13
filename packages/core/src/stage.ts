/* A stage: one WebGL2 canvas behind a section that paints the backdrop mesh and the section's own
   type ("ink"), and treats every glass element on it as a lens that bends what is under it. */

import { env } from './env';
import { addClient, epoch, kick, light, load, t0, wake, type StageDemand } from './loop';
import { cornerRadius, lensParams, materialize } from './math';
import { effectIndex, type LensEffect } from './effects';
import { FRAG, MAX_BEADS, MAX_LENSES, MAX_LIQUID, UNIFORMS, VERT } from './shader';

export type RGB = [number, number, number];

/** Live settings of the liquid field (all liquid pieces of a stage share one). */
export interface LiquidParams {
  /** width of the bending band at the rim, px (6 to 70) */
  bevel: number;
  /** refraction offset at the rim, px (0 to 90) */
  refraction: number;
  /** chromatic split, px (0 to 12) */
  dispersion: number;
  /** smooth-min radius: pieces closer than this grow a bridge, px (1 to 90) */
  merge: number;
  /** magnification of the middle (1 to 2.2) */
  magnification: number;
  /** blur of what is seen through, px (0 to 16) */
  frost: number;
  /** strength of the per-piece backdrop tint (0 = off, 0.6 recommended) */
  tint: number;
}
export const DEFAULT_LIQUID: Readonly<LiquidParams> = Object.freeze({ bevel: 30, refraction: 38, dispersion: 2.6, merge: 30, magnification: 1, frost: 0, tint: 0 });

/** Per-lens options. Anything left out falls back to the element's data-* attribute, then to the default. */
export interface LensOptions {
  /** bevel factor: 1 for cards, 1.4 to 1.6 for ornaments, 0.6 to 0.7 over labels (`data-bevel`) */
  bevel?: number;
  /** refraction offset in px; default bevel * 1.25 */
  refraction?: number;
  /** chromatic split in px; default 2.4 */
  dispersion?: number;
  /** magnification of the middle (`data-mag`), default 1 */
  magnification?: number;
  /** blur in px (`data-frost`); default the stage's `frost` (10) */
  frost?: number;
  /** what the middle does to the picture: 'kaleidoscope', 'gem', 'black-hole'… (`data-effect`), default 'none'. Made for pieces without text. */
  effect?: LensEffect;
  /** liquid pieces only: index into the four backdrop colours (`data-tint`), or an RGB triple 0..1 */
  tint?: number | RGB;
  /** a free-floating piece that fuses with its neighbours (`data-liquid`) */
  liquid?: boolean;
}

export interface ArtInfo {
  width: number;
  height: number;
  /** resolved `--art` colour of the stage element (may be empty) */
  art: string;
  /** resolved `--text` colour of the stage element */
  text: string;
  stage: Stage;
}
/** Paints extra artwork into the stage texture under the ink (2D canvas, CSS pixels). */
export type ArtPainter = (ctx: CanvasRenderingContext2D, info: ArtInfo) => void;

export interface StageOptions {
  /** mesh strength 0..1 (`data-strength`, default 0.92). Use 0.4 behind accent-coloured type. */
  strength?: number;
  /** four mesh fields [x, y, radius] in 0..1 units (`data-blobs` as "x,y,r|x,y,r|..."). */
  blobs?: Array<[number, number, number]>;
  /** CSS custom properties holding the four backdrop colours. Default the token names. */
  colors?: [string, string, string, string];
  /** CSS custom property of the ground colour. Default `--ground`. */
  ground?: string;
  /** artwork painted under the ink */
  art?: ArtPainter | null;
  /** liquid field settings; null = defaults */
  liquid?: Partial<LiquidParams> | null;
  /** blur for lenses that set none, px. Default 10. */
  frost?: number | null;
  /** lenses inside this element are skipped when scrolled out of it (a scrolling panel) */
  clip?: Element | null;
  /** the mesh drifts slowly (default true; always off under reduced motion) */
  drift?: boolean;
  /** strength of the liquid field's cast shadow (default 0.12) */
  shadow?: number;
  /** selector of text painted into the texture. Default `[data-ink]`. */
  inkSelector?: string;
}

export interface Stage {
  readonly el: HTMLElement;
  /** null when WebGL2 is unavailable, reduced transparency is asked for, or the context was lost */
  readonly canvas: HTMLCanvasElement | null;
  /** true while the WebGL path is active */
  readonly gl: boolean;
  /** true while the stage is on screen (with an 80px margin) */
  readonly visible: boolean;
  liquid: LiquidParams;
  frost: number | null;
  strength: number;
  clip: Element | null;
  art: ArtPainter | null;
  drift: boolean;
  shadow: number;
  /** Register (or update) a lens. Returns a function that removes it. */
  addLens(el: HTMLElement, opts?: LensOptions): () => void;
  removeLens(el: HTMLElement): void;
  /** Send out one ring of bending from a point in client coordinates (amplitude 9 to 16px). */
  ripple(clientX: number, clientY: number, amplitude?: number): void;
  /** Throw out droplets that fall and vanish: `count` of them (up to 12 alive), around `speed` px/s. They join the liquid field and cannot be pressed. */
  splash(clientX: number, clientY: number, count?: number, speed?: number): void;
  /** Re-read layout; with texture=true (default) also repaint ink and art. */
  invalidate(texture?: boolean): void;
  /** Re-read colours (call after changing theme variables on an ancestor that is not <html>). */
  retheme(): void;
  destroy(): void;
}

const lensOpts = new WeakMap<Element, LensOptions>();
const DEFAULT_BLOBS: Array<[number, number, number]> = [[0.16, 0.24, 0.42], [0.86, 0.2, 0.4], [0.72, 0.8, 0.46], [0.2, 0.84, 0.36]];
const TOKEN_COLORS: [string, string, string, string] = ['--backdrop-sky', '--backdrop-rose', '--backdrop-sun', '--backdrop-mint'];
/** frames a stage keeps drawing at full rate after its last change */
const SETTLE = 8;

let probe: HTMLElement | null = null;
function rgb(el: Element, name: string): RGB {
  if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); }
  probe.style.color = '';
  probe.style.color = getComputedStyle(el).getPropertyValue(name).trim() || '#000';
  const m = getComputedStyle(probe).color.match(/[\d.]+/g) || ['0', '0', '0'];
  return [+m[0] / 255, +m[1] / 255, +m[2] / 255];
}

function num(v: string | undefined): number | undefined {
  if (v === undefined || v === '') return undefined;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : undefined;
}

function parseBlobs(s: string | undefined): Array<[number, number, number]> | null {
  if (!s) return null;
  const b = s.split('|').map((p) => p.split(',').map(Number) as [number, number, number]);
  return b.length === 4 && b.every((x) => x.length === 3 && x.every(Number.isFinite)) ? b : null;
}

interface Item { top: boolean; r: number[]; p: number[]; q: number[]; m: number; fx: number }

const R = new Float32Array(MAX_LENSES * 4), P = new Float32Array(MAX_LENSES * 4), Q = new Float32Array(MAX_LENSES * 4), M = new Float32Array(MAX_LENSES * 2);
const LR = new Float32Array(MAX_LIQUID * 4), LP = new Float32Array(MAX_LIQUID * 3), LC = new Float32Array(MAX_LIQUID * 3), BD = new Float32Array(MAX_BEADS * 3);
/** how hard droplets fall, px/s² */
const FALL = 900;
interface Bead { x: number; y: number; vx: number; vy: number; r: number; born: number; life: number }

class StageImpl implements Stage {
  el: HTMLElement;
  canvas: HTMLCanvasElement | null = null;
  visible = false;
  liquid: LiquidParams;
  frost: number | null;
  strength: number;
  clip: Element | null;
  art: ArtPainter | null;
  drift: boolean;
  shadow: number;
  private colorVars: [string, string, string, string];
  private groundVar: string;
  private inkSel: string;
  private blobs: Array<[number, number, number]>;
  private ctx: WebGL2RenderingContext | null = null;
  private U: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private ftex: WebGLTexture | null = null;
  private fw = 0; private fh = 0;
  private texKey = '';
  private dirty = true;
  private sig = NaN;
  private still = 0;
  private fc = 0;
  private k: number;
  private t1 = 0;
  private rip = new Float32Array(16);
  private ri = 0;
  private ripUntil = 0;
  private beads: Bead[] = [];
  private bg: RGB = [1, 1, 1];
  private cols: RGB[] = [];
  private tints: RGB[] = [];
  private off: Array<() => void> = [];
  private dead = false;

  constructor(el: HTMLElement, o: StageOptions) {
    this.el = el;
    const ds = el.dataset;
    this.strength = o.strength ?? num(ds.strength) ?? 0.92;
    this.blobs = o.blobs ?? parseBlobs(ds.blobs) ?? DEFAULT_BLOBS;
    this.colorVars = o.colors ?? TOKEN_COLORS;
    this.groundVar = o.ground ?? '--ground';
    this.inkSel = o.inkSelector ?? '[data-ink]';
    this.art = o.art ?? null;
    this.liquid = { ...DEFAULT_LIQUID, ...(o.liquid || {}) };
    this.frost = o.frost ?? null;
    this.clip = o.clip ?? null;
    this.drift = o.drift ?? true;
    this.shadow = o.shadow ?? 0.12;
    this.k = env.reducedMotion ? 1 : 0;
    this.setup();
    const io = new IntersectionObserver((es) => {
      this.visible = es[es.length - 1].isIntersecting;
      if (this.visible) { this.dirty = true; if (this.k < 1 && !this.t1) this.t1 = performance.now(); wake(); }
    }, { rootMargin: '80px' });
    io.observe(el); this.off.push(() => io.disconnect());
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => this.invalidate());
      ro.observe(el); this.off.push(() => ro.disconnect());
    }
    /* anything that starts moving on the stage wakes the loop; the lens signature keeps it going */
    const w = () => wake();
    for (const t of ['transitionrun', 'transitionstart', 'animationstart', 'animationiteration', 'pointerdown']) {
      el.addEventListener(t, w); this.off.push(() => el.removeEventListener(t, w));
    }
    this.off.push(addClient(this));
  }

  get gl(): boolean { return !!this.ctx; }

  private setup() {
    const el = this.el;
    if (env.reducedTransparency) { el.dataset.stage = 'nogl'; return; }
    const cv = document.createElement('canvas');
    cv.className = 'lg-stage-canvas';
    cv.setAttribute('aria-hidden', 'true');
    el.insertBefore(cv, el.firstChild);
    const gl = cv.getContext('webgl2', { antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
    if (!gl) { cv.remove(); el.dataset.stage = 'nogl'; return; }
    try {
      const sh = (t: number, s: string) => {
        const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader');
        return o;
      };
      const pr = gl.createProgram()!;
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of UNIFORMS) this.U[n] = gl.getUniformLocation(pr, n);
      this.tex = gl.createTexture();
    } catch (err) {
      console.warn('[glass] stage falls back to CSS:', err);
      cv.remove(); el.dataset.stage = 'nogl'; return;
    }
    this.ctx = gl; this.canvas = cv; el.dataset.stage = 'gl';
    const lost = (e: Event) => { e.preventDefault(); this.ctx = null; this.canvas = null; cv.remove(); el.dataset.stage = 'nogl'; };
    cv.addEventListener('webglcontextlost', lost);
  }

  addLens(el: HTMLElement, opts: LensOptions = {}): () => void {
    lensOpts.set(el, { ...(lensOpts.get(el) || {}), ...opts });
    el.setAttribute('data-lens', '');
    if (opts.liquid !== undefined) { if (opts.liquid) el.setAttribute('data-liquid', ''); else el.removeAttribute('data-liquid'); }
    this.dirty = true; wake();
    return () => this.removeLens(el);
  }

  removeLens(el: HTMLElement): void {
    lensOpts.delete(el); el.removeAttribute('data-lens'); el.removeAttribute('data-liquid');
    this.dirty = true; wake();
  }

  ripple(clientX: number, clientY: number, amplitude = 12): void {
    if (env.reducedMotion || !this.ctx) return;
    const s = this.el.getBoundingClientRect(), now = performance.now();
    this.rip.set([clientX - s.left, clientY - s.top, (now - t0) / 1000, amplitude], (this.ri++ % 4) * 4);
    this.ripUntil = now + 1650; kick(1700);
  }

  splash(clientX: number, clientY: number, count = 6, speed = 260): void {
    if (env.reducedMotion || !this.ctx) return;
    const s = this.el.getBoundingClientRect(), x = clientX - s.left, y = clientY - s.top, born = performance.now(), n = Math.max(0, Math.min(MAX_BEADS, Math.floor(count)));
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random() * 0.7) / n) * Math.PI * 2, v = speed * (0.5 + Math.random() * 0.7);
      this.beads.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, r: 5 + Math.random() * 8, born, life: 0.45 + Math.random() * 0.35 });
    }
    this.beads = this.beads.slice(-MAX_BEADS); kick(900);
  }

  invalidate(texture = true): void { if (texture) this.texKey = ''; this.dirty = true; wake(); }
  retheme(): void { this.invalidate(true); }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.off.forEach((f) => f()); this.off = [];
    const gl = this.ctx;
    if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    this.ctx = null; this.canvas?.remove(); this.canvas = null;
    delete this.el.dataset.stage;
  }

  /* paint the stage's own type and art at the exact place the (now transparent) DOM text sits */
  private ink(w: number, h: number, dpr: number): HTMLCanvasElement {
    const cv = document.createElement('canvas'); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d')!; g.scale(dpr, dpr);
    const sr = this.el.getBoundingClientRect(), scs = getComputedStyle(this.el);
    const text = scs.getPropertyValue('--text').trim() || '#000';
    if (this.art) this.art(g, { width: w, height: h, art: scs.getPropertyValue('--art').trim(), text, stage: this });
    const gs = g as CanvasRenderingContext2D & { letterSpacing?: string };
    this.el.querySelectorAll(this.inkSel).forEach((el) => {
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
      let node: Node | null;
      while ((node = tw.nextNode())) {
        const par = node.parentElement!, cs = getComputedStyle(par), txt = node.textContent || '';
        let run = '', rx = 0, ry = 0, rh = 0, last: number | null = null;
        g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
        const ic = cs.getPropertyValue('--lg-ink').trim();
        g.fillStyle = ic && ic.toLowerCase() !== 'currentcolor' ? ic : text; g.textBaseline = 'alphabetic';
        if ('letterSpacing' in g) gs.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        const flush = () => {
          if (!run) return;
          const m = g.measureText(run), a = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.88, d = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.12;
          g.fillText(run, rx - sr.left, ry - sr.top + (rh - a - d) / 2 + a); run = '';
        };
        for (let i = 0; i < txt.length; i++) {
          range.setStart(node, i); range.setEnd(node, i + 1);
          const r = range.getClientRects()[0]; if (!r || !r.width) continue;
          if (last === null || Math.abs(r.top - last) > 2) { flush(); rx = r.left; ry = r.top; rh = r.height; last = r.top; }
          run += txt[i];
        }
        flush();
      }
    });
    if ('letterSpacing' in g) gs.letterSpacing = '0px';
    return cv;
  }

  /* the first pass is kept in a texture, so glass that lies on other glass bends what that glass already bent */
  private target(cw: number, ch: number) {
    const gl = this.ctx!;
    if (!this.fbo) { this.fbo = gl.createFramebuffer(); this.ftex = gl.createTexture(); }
    if (this.fw === cw && this.fh === ch) return;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ftex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ftex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); this.fw = cw; this.fh = ch;
  }

  /** Called by the loop. Draws when needed and says how much the loop is still needed. */
  frame(now: number, mode: 'full' | 'drift'): StageDemand {
    const gl = this.ctx;
    if (!gl || !this.visible || this.dead) return 'idle';
    const el = this.el, U = this.U, calm = env.reducedMotion;
    const w = el.clientWidth, h = el.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, Math.max(1, (env.finePointer ? 1.5 : 1.25) * (load.level > 1 ? 0.8 : 1)));
    if (!w || !h) return 'idle';
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr), cv = this.canvas!;
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const key = w + '|' + h + '|' + dpr + '|' + epoch.n;
    if (this.texKey !== key) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.ink(w, h, dpr)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D); this.texKey = key; this.dirty = true;
      this.bg = rgb(el, this.groundVar);
      this.cols = this.colorVars.map((n) => rgb(el, n));
      this.tints = this.cols.map((c) => { const m = Math.max(c[0], c[1], c[2]) || 1; return c.map((v) => (v / m) * 0.85 + 0.15) as RGB; });
    }
    if (this.k < 1) { if (calm) this.k = 1; else if (this.t1) this.k = materialize(now - this.t1); }

    const lq = this.liquid, sr = el.getBoundingClientRect(), items: Item[] = [];
    let ln = 0, over = false, mips = false, sig = 0, bx0 = 1e5, by0 = 1e5, bx1 = -1e5, by1 = -1e5;
    const lenses = el.querySelectorAll<HTMLElement>('[data-lens]');
    const cr = this.clip ? this.clip.getBoundingClientRect() : null;
    for (let i = 0; i < lenses.length; i++) {
      const le = lenses[i], r = le.getBoundingClientRect();
      if (!r.width || !r.height || le.hidden) continue;
      if (cr && le !== this.clip && this.clip!.contains(le) && (r.top < cr.top || r.bottom > cr.bottom)) continue;
      const cs = getComputedStyle(le); if (cs.opacity === '0' || cs.display === 'none') continue;
      const o = lensOpts.get(le) || {}, ds = le.dataset;
      const liq = o.liquid ?? le.hasAttribute('data-liquid'); if (liq && ln >= MAX_LIQUID) continue;
      const frostSet = o.frost ?? num(ds.frost), mag = o.magnification ?? num(ds.mag), tintOpt = o.tint ?? num(ds.tint), fx = effectIndex(o.effect ?? ds.effect);
      const op = parseFloat(cs.opacity);
      const x = r.left - sr.left, y = r.top - sr.top;
      sig += x * 1.3 + y * 2.1 + r.width * 3.7 + r.height * 5.3 + op * 97 + (frostSet || 0) + (mag || 0) * 11 + (parseFloat(cs.borderTopLeftRadius) || 0) * 43 + (typeof tintOpt === 'number' ? tintOpt : 1) * 47 + fx * (67 + i);
      const rad = cornerRadius(cs.borderTopLeftRadius, r.width, r.height);
      if (liq) {
        bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x + r.width); by1 = Math.max(by1, y + r.height);
        LR.set([x, y, r.width, r.height], ln * 4); LP.set([rad, mag ?? lq.magnification, fx], ln * 3); if (fx) mips = true;
        LC.set(tintOpt === undefined ? [1, 1, 1] : typeof tintOpt === 'number' ? this.tints[Math.abs(Math.floor(tintOpt)) % 4] : tintOpt, ln * 3);
        ln++; continue;
      }
      const lp = lensParams(r.width, r.height, o.bevel ?? num(ds.bevel) ?? 1);
      const frost = frostSet ?? (this.frost !== null ? this.frost : 10);
      const top = !!le.parentElement?.closest('[data-lens]'); if (top) { over = true; if (frost > 0.5 || fx) mips = true; }
      const refr = o.refraction ?? lp.refraction, disp = o.dispersion ?? 2.4;
      sig += refr * 0.7 + disp * 0.9;
      items.push({ top, r: [x, y, r.width, r.height], p: [rad, lp.bevel, refr, disp], q: [frost, 1, 1.5, this.k * op], m: mag ?? 1, fx });
    }
    this.beads = this.beads.filter((b) => now - b.born < b.life * 1000);
    const bn = this.beads.length;
    this.beads.forEach((b, i) => {
      const age = Math.max(0, now - b.born) / 1000, k = age / b.life, x = b.x + b.vx * age, y = b.y + b.vy * age + 0.5 * FALL * age * age;
      BD.set([x, y, b.r * Math.sqrt(1 - k * k)], i * 3);
      bx0 = Math.min(bx0, x - b.r); by0 = Math.min(by0, y - b.r); bx1 = Math.max(bx1, x + b.r); by1 = Math.max(by1, y + b.r);
      sig += x * 1.3 + y * 2.1;
    });
    if (ln || bn) { over = true; if (lq.frost > 0.5) mips = true; }
    sig += lq.bevel + lq.refraction * 3 + lq.dispersion * 7 + lq.merge * 13 + lq.magnification * 17 + lq.frost * 19 + lq.tint * 23 + light.x * 29 + light.y * 31 + w + h * 2 + dpr * 41 + (this.frost ?? -1) * 53 + this.strength * 59 + this.shadow * 61;

    const changed = sig !== this.sig || this.dirty || this.k < 1 || now < this.ripUntil || bn > 0;
    this.still = changed ? 0 : this.still + 1;
    this.fc++;
    const drifting = this.drift && !calm;
    let demand: StageDemand = 'full';
    if (this.still >= SETTLE) {
      if (!drifting) return 'idle';
      demand = 'drift';
      if (mode === 'full' && this.fc % 3) return demand;   /* at full rate, a still stage is drawn every third frame */
    } else if (load.level && !this.dirty && this.fc % 2) return demand;
    this.sig = sig; this.dirty = false;

    const bm = Math.max(1, lq.merge) + 36;
    const fill = (top: boolean) => {
      let n = 0;
      for (let i = 0; i < items.length && n < MAX_LENSES; i++) { const it = items[i]; if (it.top !== top) continue; R.set(it.r, n * 4); P.set(it.p, n * 4); Q.set(it.q, n * 4); M.set([it.m, it.fx], n * 2); n++; }
      gl.uniform1i(U.uN, n); gl.uniform4fv(U.uR, R); gl.uniform4fv(U.uP, P); gl.uniform4fv(U.uQ, Q); gl.uniform2fv(U.uM, M);
    };
    const l = Math.hypot(light.x, light.y) || 1;
    gl.viewport(0, 0, cw, ch); gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uPrev, 1); gl.uniform2f(U.uView, w, h); gl.uniform2f(U.uLd, light.x / l, light.y / l);
    gl.uniform3fv(U.uBg, this.bg); gl.uniform3fv(U.uC, this.cols.flat()); gl.uniform3fv(U.uB, this.blobs.flat());
    gl.uniform1f(U.uS, this.strength); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uT, drifting ? (now - t0) / 1000 : 0);
    gl.uniform4fv(U.uLR, LR); gl.uniform3fv(U.uLP, LP); gl.uniform3fv(U.uBd, BD); gl.uniform3fv(U.uLC, LC); gl.uniform1f(U.uLT, lq.tint || 0); gl.uniform1f(U.uK, this.k);
    gl.uniform4f(U.uLA, lq.bevel, lq.refraction, lq.dispersion, Math.max(1, lq.merge)); gl.uniform1f(U.uLF, lq.frost); gl.uniform1f(U.uSh, this.shadow);
    gl.uniform4f(U.uLB, bx0 - bm, by0 - bm, bx1 + bm, by1 + bm); gl.uniform4fv(U.uRp, this.rip); gl.uniform1f(U.uNow, (now - t0) / 1000);
    gl.uniform1i(U.uMode, 1); gl.uniform1i(U.uLN, 0); gl.uniform1i(U.uBN, 0); fill(false);
    if (!over) { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return demand; }
    this.target(cw, ch);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, this.ftex);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.uniform1i(U.uMode, 2); gl.uniform1i(U.uLN, ln); gl.uniform1i(U.uBN, bn); fill(true); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
    return demand;
  }
}

/**
 * Put a section on a stage. The element gets `data-stage="gl"` (WebGL2 path) or `data-stage="nogl"`
 * (CSS fallback: show a CSS backdrop and frosted glass, keep DOM text visible).
 * Lenses are every descendant with `data-lens` (or registered with `addLens`); text to paint is `[data-ink]`.
 */
export function createStage(el: HTMLElement, options: StageOptions = {}): Stage {
  if (!(el instanceof HTMLElement)) throw new TypeError('vitreo: createStage needs an element (got ' + (el === null ? 'null' : typeof el) + '). Check the selector.');
  return new StageImpl(el, options);
}
