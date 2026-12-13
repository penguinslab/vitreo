/* Lens effects: what a piece of glass does to the picture in its middle, besides bending it at the rim.
   One GLSL chunk, shared by the stage shader and by anyone who writes their own pass (the World time demo does). */

/** Every effect, in shader order: the index in this list is the number the GLSL takes. `none` is plain glass. */
export const LENS_EFFECTS = ['none', 'kaleidoscope', 'fluted', 'bubble', 'swirl', 'mirror', 'gem', 'pixel', 'line', 'black-hole'] as const;
export type LensEffect = (typeof LENS_EFFECTS)[number];

/** The GLSL number of an effect. Unknown names are plain glass (0). */
export function effectIndex(name: string | null | undefined): number {
  return Math.max(0, (LENS_EFFECTS as readonly string[]).indexOf(name || 'none'));
}

/**
 * GLSL ES 3.00. Before or after this chunk, define `vec3 lgTap(vec2 p, float lod)`: the picture under the glass
 * at p (CSS px, y down), blurred by 2^lod device px. Then call
 * `lgEffect(index, u, c, r, q, light)` with u = offset from the piece's centre c (px), r = half its short side (px),
 * q = 0 in the middle to 1 at the rim, light = unit vector toward the light.
 * Nothing here depends on time, so a stage at rest can stop drawing; facets and stripes turn as the piece moves.
 */
export const EFFECT_GLSL = `
vec3 lgTap(vec2 p, float lod);
vec3 lgEffect(int fx, vec2 u, vec2 c, float r, float q, vec2 light){
  float spin = (c.x + c.y) * .012; vec3 e;
  if (fx == 1) { // kaleidoscope: eight mirrored wedges
    float g = .7853982, a = abs(mod(atan(u.y, u.x) + spin, g) - g * .5) + spin * .7; vec2 h = length(u) * vec2(cos(a), sin(a));
    e = vec3(lgTap(c + h * 1.02, 0.).r, lgTap(c + h * 1.15, 0.).g, lgTap(c + h * 1.28, 0.).b);
    e *= 1. + .10 * smoothstep(0., .2, abs(mod(atan(u.y, u.x) + spin, g * .5) - g * .25));
  } else if (fx == 2) { // fluted: upright ribs, each a small lens
    float w = 12., s = fract(u.x / w) - .5; e = lgTap(c + vec2(u.x + s * w * 3.4, u.y), .5);
    e *= 1. - .24 * smoothstep(.28, .5, abs(s)); e += .16 * exp(-pow(abs(s + .2) * 8., 2.));
  } else if (fx == 3) { // soap bubble: thin-film colours, stronger toward the rim
    e = lgTap(c + u * (1. - .16 * q * q), 0.); float f = 1.1 + .9 * u.y / r + .35 * sin(u.x / r * 3. + spin * 5.) + 1.3 * q * q;
    vec3 h = .5 + .5 * cos(6.2831853 * (f * vec3(1., 1.22, 1.5) + vec3(0., .1, .2))); e = mix(e, e * .5 + h * .62, .14 + .62 * q * q * q);
  } else if (fx == 4) { // swirl: turned most in the middle
    float a = (1. - q) * (1. - q) * 6.5, k = cos(a), s = sin(a); e = lgTap(c + mat2(k, s, -s, k) * u * 1.1, 0.);
    e *= 1. + .16 * sin(atan(u.y, u.x) * 3. + a * 3.) * (1. - q);
  } else if (fx == 5) { // mirror ball: the surroundings, reversed
    vec2 m = u / r; float z = sqrt(max(0., 1. - q * q)); vec2 h = 2. * z * m / (.40 + 2. * z * z); e = lgTap(c - h * r * 2.4, .6);
    float y = dot(e, vec3(.2126, .7152, .0722)); e = mix(vec3(y), e, .6) * (.62 + .5 * z) + .06; e += .9 * exp(-dot(m - light * .45, m - light * .45) * 60.);
  } else if (fx == 6) { // gem: eight facets around a flat table
    float g = .7853982, a = atan(u.y, u.x) + spin * .5, id = floor(a / g), k = (id + .5) * g - spin * .5, ring = q * cos(a - (id + .5) * g);
    vec2 dir = vec2(cos(k), sin(k)); float on = step(.40, ring), two = step(.74, ring); vec2 f = -dir * (on * r * .62 + two * r * .5);
    e = vec3(lgTap(c + u + f * .88, 0.).r, lgTap(c + u + f, 0.).g, lgTap(c + u + f * 1.12, 0.).b); e *= 1. + on * .42 * dot(dir, light) + .10 * (1. - on);
    float ln = min(abs(ring - .40), abs(ring - .74)) * r, ed = abs(fract(a / g + .5) - .5) * g * q * r; e += .35 * exp(-ln) + on * .35 * exp(-ed);
  } else if (fx == 7) { // pixel art: flat tiles with a lit corner
    float w = 9.; vec2 f = fract(u / w) - .5; e = lgTap(c + (floor(u / w) + .5) * w, 2.); e = floor(e * 7. + .5) / 7.;
    e *= 1. - .3 * smoothstep(.40, .48, max(abs(f.x), abs(f.y))); e += .10 * step(f.x + f.y, -.55);
  } else if (fx == 8) { // line drawing: only the edges of the picture, light on blue
    vec2 p = c + u; float a = dot(lgTap(p + vec2(.8, 0.), 0.) - lgTap(p - vec2(.8, 0.), 0.), vec3(.5)), b = dot(lgTap(p + vec2(0., .8), 0.) - lgTap(p - vec2(0., .8), 0.), vec3(.5));
    e = mix(vec3(.03, .13, .33), vec3(.80, .95, 1.), smoothstep(.015, .14, length(vec2(a, b))));
  } else { // black hole: the picture flips inside the light ring; a tilted disc glows around a dark middle
    float k = mix(1. - .25 / max(q * q, .05), 1., smoothstep(.55, 1., q)); e = lgTap(c + u * k, 0.) * mix(.55, 1., smoothstep(.45, .95, q));
    vec2 t = mat2(.951, .309, -.309, .951) * u / r; float hole = smoothstep(.29, .33, q), d = length(vec2(t.x, t.y * 4.6)), band = smoothstep(.33, .44, d) * smoothstep(.94, .5, d);
    e += vec3(1., .62, .24) * .75 * exp(-pow((q - .39) / .055, 2.)); e += vec3(1., .92, .76) * exp(-pow((q - .335) / .022, 2.)); e *= hole;
    vec3 glow = mix(vec3(1., .50, .14), vec3(1., .94, .80), smoothstep(.80, .42, d)) * (1. - .30 * t.x / max(d, .3)) * (.92 + .08 * sin(d * 70.));
    e = mix(e, glow, band * (t.y > 0. ? 1. : hole));
  }
  return e;
}
`;
