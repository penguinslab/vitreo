/**
 * Refraction that bends the content underneath (HTML-in-Canvas): browser detection and shaders.
 *
 * ## Why HTML-in-Canvas
 *
 * An SVG `backdrop-filter: url(#filter)` approach re-reads the screen under the glass **every frame**
 * and was measured at 17-22fps on Android Chrome. HTML-in-Canvas lets the browser render the content
 * (`<main>`) into a GPU texture **only when it changes**; one shader then bends that texture into the
 * glass shapes (measured at ~76fps, worst frame 17ms, on the same class of device).
 *
 * ## Two API generations
 *
 * - `v157`: Chrome 157 stable. `<canvas content="drawable">`, child `drawable`, `texElementSubImage2D`, `updateElementGeometry`
 * - `trial`: earlier flagged trial. `<canvas layoutsubtree>`, `texElementImage2D`
 *
 * Neither: `null` (falls back to CSS blur + rim light).
 *
 * Reference: hyalite (https://github.com/VII-Cae/hyalite--liquid-glass, MIT (c) 2026 VII-Cae). No code was copied;
 * the split of bevel width / thickness / dispersion / rim light and "bend harder near the edge" were used as reference.
 */

export type CanvasApi = "v157" | "trial";

type GL2Ext = WebGL2RenderingContext & {
  texElementSubImage2D?: (...a: unknown[]) => void;
  texElementImage2D?: (...a: unknown[]) => void;
};

/** Whether this browser has HTML-in-Canvas. null during SSR. */
export function detectCanvasApi(): CanvasApi | null {
  if (typeof document === "undefined") return null;
  try {
    const c = document.createElement("canvas") as HTMLCanvasElement & { content?: string };
    c.setAttribute("content", "drawable");
    c.setAttribute("layoutsubtree", "");
    const gl = c.getContext("webgl2") as GL2Ext | null;
    if (!gl) return null;
    const found: CanvasApi | null =
      typeof gl.texElementSubImage2D === "function" && c.content === "drawable" ? "v157" : typeof gl.texElementImage2D === "function" ? "trial" : null;
    // Release the probe context (browsers cap the number of WebGL contexts).
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return found;
  } catch {
    return null;
  }
}

/** Maximum lenses drawn at once (length of the shader arrays). */
export const MAX_LENSES = 8;

/** Shape and frost of one lens, in CSS px. */
export interface LensShape {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  /** Inner blur (CSS px). */
  frost: number;
}

/** Optical strength from the shape (smaller pills get a thinner, shallower bevel). */
export function lensOptics(s: LensShape) {
  const short = Math.min(s.w, s.h);
  const bevel = Math.min(22, short / 2.6);
  return { bevel, thick: bevel * 1.25, disp: 2.2, rim: 1.0, sat: 1.5 };
}

/* ---------- materialize-in ---------- */

/** Time (ms) for refraction to ramp from 0 to full. */
export const MATERIALIZE_MS = 320;

/**
 * Refraction strength (0..1) for a lens registered `elapsed` ms ago (cubic ease-out).
 * Liquid Glass does not fade in; it materializes by increasing how much it bends light.
 * Frost is not ramped (the content would flash sharp for a moment); only bend, rim light and rim shade.
 */
export function materializeStrength(elapsed: number, reduced = false): number {
  if (reduced || !(elapsed < MATERIALIZE_MS)) return 1;
  const x = Math.max(0, elapsed) / MATERIALIZE_MS;
  return 1 - (1 - x) ** 3;
}

/* ---------- rim light direction ---------- */

/** Rotate the default light direction (from the top-left) by `angle`. Passed to the shader as `uLd`. */
export function lightDir(angle: number): [number, number] {
  const bx = -0.45, by = -1;
  const l = Math.hypot(bx, by);
  const c = Math.cos(angle), s = Math.sin(angle);
  return [(bx * c - by * s) / l, (bx * s + by * c) / l];
}

export const VERT = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; vUv.y = 1. - vUv.y; gl_Position = vec4(p, 0, 1); }`;

/**
 * Composite the content over the background colour and bend it only inside the glass.
 * - The content texture has mipmaps; blur is a textureLod lookup (smooth without extra taps)
 * - Dispersion samples R/G/B at slightly different offsets
 * - **Only the bevel band bends.** Inside it there is no bend and no rim, so it samples once and moves on
 * - Normals are analytic (no 4x finite-difference `sdRR`). Corners use 1.5x radius to hide the seam
 * - `Q.w` is the materialize strength (`materializeStrength`), applied to bend, rim light and rim shade
 */
export const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uContent;
uniform vec2 uView;          // canvas size in CSS px
uniform vec3 uBg;            // background colour (where content is transparent)
uniform float uDpr, uHas, uLi;
uniform vec2 uLd;            // rim light direction
uniform int uN;
uniform vec4 uR[${MAX_LENSES}], uP[${MAX_LENSES}], uQ[${MAX_LENSES}];
in vec2 vUv; out vec4 o;
float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.)) + min(max(q.x,q.y),0.) - r; }
// Gradient of sdRR (outward unit vector): from the corner centre inside a corner, else the nearest edge.
vec2 nRR(vec2 p, vec2 b, float r){
  vec2 s = sign(p), q = abs(p) - b + r;
  if (q.x > 0. && q.y > 0.) return s * normalize(q);
  return q.x > q.y ? vec2(s.x, 0.) : vec2(0., s.y);
}
vec3 scene(vec2 px, float lod){
  vec2 uv = clamp(px / uView, vec2(0.), vec2(1.));
  if (uHas < .5) return uBg;
  vec4 c = textureLod(uContent, uv, lod);
  return c.rgb + uBg * (1. - c.a);   // content texture is premultiplied
}
void main(){
  vec2 px = vUv * uView;
  vec3 col = scene(px, 0.);
  for (int i = 0; i < ${MAX_LENSES}; i++) {
    if (i >= uN) break;
    vec4 R = uR[i], P = uP[i], Q = uQ[i];   // R: x,y,w,h  P: radius,bevel,thick,disp  Q: frost,rim,sat,-
    vec2 c = R.zw * .5, p = px - R.xy - c;
    float rad = min(P.x, min(c.x, c.y));
    float d = sdRR(p, c, rad);
    float aa = clamp(.5 - d * uDpr, 0., 1.);
    if (aa <= 0.) continue;
    float e = -d;
    float t = clamp(1. - e / P.y, 0., 1.);
    float lod = log2(max(Q.x * uDpr, 1.));
    vec3 L;
    if (t <= 0. && e >= 1.8) {
      // Inside the bevel: no bend, no rim. Sample once.
      L = scene(px, lod);
      L = mix(vec3(dot(L, vec3(.2126,.7152,.0722))), L, Q.z);
      col = mix(col, clamp(L, 0., 1.), aa);
      continue;
    }
    float k = Q.w;
    vec2 n = nRR(p, c, min(rad * 1.5, min(c.x, c.y)));
    vec2 off = n * P.z * pow(t, 2.4) * k, dsp = n * P.w * t * t * k;
    L = vec3(scene(px + off - dsp, lod).r, scene(px + off, lod).g, scene(px + off + dsp, lod).b);
    float l = dot(L, vec3(.2126,.7152,.0722));
    L = mix(vec3(l), L, Q.z);
    L *= 1. - .16 * pow(t, 3.) * k;
    vec2 Ld = uLd;
    float rim = smoothstep(1.8, 0., e) * k;
    L += vec3((pow(max(dot(n,Ld),0.),1.6) + pow(max(-dot(n,Ld),0.),2.) * .45) * rim * Q.y * .85 * uLi + .10 * t * t * k * Q.y * max(dot(n,Ld)*.5+.5, 0.));
    col = mix(col, clamp(L, 0., 1.), aa);
  }
  o = vec4(col, 1.);
}`;
