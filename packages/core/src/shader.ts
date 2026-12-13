/* The stage shader: a drifting colour mesh plus the section's inked type, bent by every lens on it.
   Pass 1 (uMode 1) draws the scene and the top-level lenses; pass 2 (uMode 2) reads pass 1 and draws
   nested lenses and the liquid field (smooth-min of all liquid pieces, with cast shadow and rim light). */

import { EFFECT_GLSL } from './effects';

/** Ordinary lenses per pass. */
export const MAX_LENSES = 18;
/** Liquid pieces per stage. */
export const MAX_LIQUID = 12;
/** Ripples alive at once per stage. */
export const MAX_RIPPLES = 4;
/** Droplets of `splash()` alive at once per stage. */
export const MAX_BEADS = 12;

export const VERT = '#version 300 es\nin vec2 p; out vec2 vUv;\nvoid main(){ vUv = p * .5 + .5; vUv.y = 1. - vUv.y; gl_Position = vec4(p, 0, 1); }';

const MAX = MAX_LENSES, LMAX = MAX_LIQUID;

export const FRAG = '#version 300 es\nprecision highp float;\n' +
  'uniform sampler2D uTex, uPrev; uniform int uMode; uniform vec2 uView, uLd; uniform vec3 uBg; uniform vec3 uC[4]; uniform vec3 uB[4];\n' +
  'uniform float uDpr, uT, uS; uniform int uN; uniform vec4 uR[' + MAX + '], uP[' + MAX + '], uQ[' + MAX + ']; uniform vec2 uM[' + MAX + '];\n' +
  'uniform int uLN; uniform vec4 uLR[' + LMAX + '], uLA; uniform vec3 uLP[' + LMAX + '], uBd[' + MAX_BEADS + ']; uniform int uBN; uniform float uK, uLF, uNow, uSh; uniform vec4 uRp[4]; uniform vec3 uLC[' + LMAX + ']; uniform float uLT; uniform vec4 uLB;\n' +
  'in vec2 vUv; out vec4 o;\n' +
  'float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.)) + min(max(q.x,q.y),0.) - r; }\n' +
  'vec2 nRR(vec2 p, vec2 b, float r){ vec2 s = sign(p), q = abs(p) - b + r; if (q.x > 0. && q.y > 0.) return s * normalize(q); return q.x > q.y ? vec2(s.x, 0.) : vec2(0., s.y); }\n' +
  'float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }\n' +
  'float fd(vec2 px){ float d = 1e5; for (int i = 0; i < ' + LMAX + '; i++) { if (i >= uLN) break; vec4 R = uLR[i]; vec2 c = R.zw * .5; d = smin(d, sdRR(px - R.xy - c, c, min(uLP[i].x, min(c.x, c.y))), uLA.w); }\n' +
  '  for (int i = 0; i < ' + MAX_BEADS + '; i++) { if (i >= uBN) break; if (uBd[i].z > 0.) d = smin(d, length(px - uBd[i].xy) - uBd[i].z, uLA.w * .5); } return d; }\n' +
  'vec3 mesh(vec2 px){ vec2 uv = px / uView; float asp = uView.x / uView.y; vec3 col = uBg;\n' +
  '  for (int i = 0; i < 4; i++) { float f = float(i); vec2 c = uB[i].xy + .05 * vec2(sin(uT * .21 + f * 1.7), cos(uT * .17 + f * 2.3));\n' +
  '    vec2 d = (uv - c) * vec2(asp, 1.); col = mix(col, uC[i], exp(-dot(d, d) / (uB[i].z * uB[i].z)) * uS); }\n' +
  '  return col; }\n' +
  'vec2 rip(vec2 px){ vec2 o = vec2(0.); for (int i = 0; i < 4; i++) { vec4 r = uRp[i]; float a = uNow - r.z; if (r.w <= 0. || a < 0. || a > 1.6) continue;\n' +
  '    vec2 d = px - r.xy; float l = length(d) + 1e-3, x = l - a * 380.; o += d / l * sin(x * .11) * exp(-x * x / 3600.) * r.w * (1. - a / 1.6); } return o; }\n' +
  'vec3 scene(vec2 px, float lod){ if (uMode == 2) { vec2 q = px / uView; return textureLod(uPrev, vec2(q.x, 1. - q.y), lod).rgb; } px += rip(px); vec3 m = mesh(px); vec2 uv = px / uView; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return m;\n' +
  '  vec4 t = textureLod(uTex, uv, lod); return m * (1. - t.a) + t.rgb; }\n' +
  EFFECT_GLSL + 'vec3 lgTap(vec2 p, float lod){ return scene(p, lod); }\n' +
  'void main(){ vec2 px = vUv * uView; vec3 col = scene(px, 0.);\n' +
  '  for (int i = 0; i < ' + MAX + '; i++) { if (i >= uN) break; vec4 R = uR[i], P = uP[i], Q = uQ[i];\n' +
  '    vec2 c = R.zw * .5, p = px - R.xy - c; float rad = min(P.x, min(c.x, c.y)); float d = sdRR(p, c, rad);\n' +
  '    float aa = clamp(.5 - d * uDpr, 0., 1.); if (aa <= 0.) continue;\n' +
  '    float e = -d, t = clamp(1. - e / P.y, 0., 1.), lod = log2(max(Q.x * uDpr, 1.)), k = Q.w; int fx = int(uM[i].y + .5);\n' +
  '    vec2 base = R.xy + c + p / mix(1., uM[i].x, k); vec3 L;\n' +
  '    if (fx == 0 && t <= 0. && e >= 1.8) { L = scene(base, lod); L = mix(vec3(dot(L, vec3(.2126,.7152,.0722))), L, Q.z); col = mix(col, clamp(L, 0., 1.), aa); continue; }\n' +
  '    vec2 n = nRR(p, c, min(rad * 1.5, min(c.x, c.y)));\n' +
  '    vec2 off = n * P.z * pow(t, 2.4) * k, dsp = n * P.w * t * t * k;\n' +
  '    L = vec3(scene(base + off - dsp, lod).r, scene(base + off, lod).g, scene(base + off + dsp, lod).b);\n' +
  '    if (fx > 0) { float m = min(c.x, c.y), q = clamp(1. - e / m, 0., 1.); L = mix(L, lgEffect(fx, p, R.xy + c, m, q, uLd), smoothstep(1., .95, q) * k); }\n' +
  '    L = mix(vec3(dot(L, vec3(.2126,.7152,.0722))), L, Q.z); L *= 1. - .16 * pow(t, 3.) * k;\n' +
  '    float rim = smoothstep(1.8, 0., e) * k;\n' +
  '    L += vec3((pow(max(dot(n,uLd),0.),1.6) + pow(max(-dot(n,uLd),0.),2.) * .45) * rim * Q.y * .85 + .10 * t * t * k * Q.y * max(dot(n,uLd)*.5+.5, 0.));\n' +
  '    col = mix(col, clamp(L, 0., 1.), aa); }\n' +
  '  if (uLN + uBN > 0 && px.x > uLB.x && px.y > uLB.y && px.x < uLB.z && px.y < uLB.w) { float d = fd(px), k = uK;\n' +
  '    if (d > -1.) col *= 1. - uSh * k * smoothstep(18., -6., fd(px + uLd * 12.));\n' +
  '    float aa = clamp(.5 - d * uDpr, 0., 1.);\n' +
  '    if (aa > 0.) { float e = -d, t = clamp(1. - e / uLA.x, 0., 1.), lf = log2(max(uLF * uDpr, 1.));\n' +
  '      vec2 n = vec2(0.); if (t > 0. || e < uLA.x * .8) { vec2 g = vec2(fd(px + vec2(1., 0.)) - d, fd(px + vec2(0., 1.)) - d); if (dot(g, g) > 1e-6) n = normalize(g); }\n' +
  '      vec2 mo = vec2(0.); vec3 tc = vec3(1e-4); float ws = 1e-4;\n' +
  '      for (int i = 0; i < ' + LMAX + '; i++) { if (i >= uLN) break; vec4 R = uLR[i]; vec2 c = R.zw * .5, p = px - R.xy - c;\n' +
  '        float w = exp(-max(sdRR(p, c, min(uLP[i].x, min(c.x, c.y))), -60.) / 18.); mo += w * (p / mix(1., uLP[i].y, k) - p); tc += w * uLC[i]; ws += w; }\n' +
  '      for (int i = 0; i < ' + MAX_BEADS + '; i++) { if (i >= uBN) break; if (uBd[i].z <= 0.) continue; float w = exp(-max(length(px - uBd[i].xy) - uBd[i].z, -60.) / 18.); tc += w; ws += w; }\n' +
  '      vec2 base = px + mo / ws, off = n * uLA.y * pow(t, 2.4) * k, dsp = n * uLA.z * t * t * k;\n' +
  '      vec3 L = vec3(scene(base + off - dsp, lf).r, scene(base + off, lf).g, scene(base + off + dsp, lf).b);\n' +
  '      for (int i = 0; i < ' + LMAX + '; i++) { if (i >= uLN) break; int fx = int(uLP[i].z + .5); if (fx == 0) continue; vec4 R = uLR[i]; vec2 c = R.zw * .5, p = px - R.xy - c;\n' +
  '        float m = min(c.x, c.y), s = sdRR(p, c, min(uLP[i].x, m)); if (s >= 0.) continue; float q = clamp(1. + s / m, 0., 1.);\n' +
  '        L = mix(L, lgEffect(fx, p, R.xy + c, m, q, uLd), min(exp(-max(s, -60.) / 18.) / ws, 1.) * smoothstep(1., .95, q) * k); }\n' +
  '      L = mix(vec3(dot(L, vec3(.2126,.7152,.0722))), L, 1.5); L *= 1. - .16 * pow(t, 3.) * k; if (uLT > 0.) { vec3 c = tc / ws; L = mix(L, L * c, uLT) + uLT * .25 * c * (1. - dot(c, vec3(.3333))); }\n' +
  '      float rim = smoothstep(1.8, 0., e) * k, lit = dot(n, uLd), bw = uLA.x * .17, bx = (e - uLA.x * .4) / bw, band = exp(-bx * bx);\n' +
  '      L *= 1. - .2 * k * smoothstep(0., 1., t) * max(-lit, 0.);\n' +
  '      L += vec3(band * k * (.2 * pow(max(lit, 0.), 3.) + .07 * pow(max(-lit, 0.), 2.)));\n' +
  '      L += vec3((pow(max(lit,0.),1.6) + pow(max(-lit,0.),2.) * .45) * rim * .85 + .10 * t * t * k * max(lit*.5+.5, 0.));\n' +
  '      col = mix(col, clamp(L, 0., 1.), aa); } }\n' +
  '  o = vec4(col, 1.); }';

export const UNIFORMS = ['uTex', 'uView', 'uLd', 'uBg', 'uC', 'uB', 'uDpr', 'uT', 'uS', 'uN', 'uR', 'uP', 'uQ', 'uM', 'uLN', 'uLR', 'uLP', 'uK', 'uLA', 'uLF', 'uRp', 'uNow', 'uPrev', 'uMode', 'uLC', 'uLT', 'uLB', 'uSh', 'uBd', 'uBN'] as const;
