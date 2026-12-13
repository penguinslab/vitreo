/* Fixed controls (nav, dock) float over ordinary DOM where a stage cannot reach. In Chromium they get
   edge refraction from an SVG displacement map in backdrop-filter; elsewhere they stay frosted. */

import { env } from './env';
import type { Handle } from './jelly';

const NS = 'http://www.w3.org/2000/svg';
let defs: SVGDefsElement | null = null, seq = 0;

function getDefs(): SVGDefsElement {
  if (defs && defs.isConnected) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs); document.body.appendChild(svg);
  return defs;
}

export interface SvgRefractionOptions {
  /** blur after displacement, px (default 8) */
  blur?: number;
  /** saturation (default 1.1) */
  saturate?: number;
  /** rim band as a fraction of the height (default 0.26, at least 8px) */
  rim?: number;
  /** displacement scale as a fraction of the height (default 0.9) */
  scale?: number;
}

/** Edge refraction for a pill-shaped fixed control. No-op outside Chromium or under reduced transparency. */
export function attachSvgRefraction(el: HTMLElement, o: SvgRefractionOptions = {}): Handle {
  if (!env.chromium || env.reducedTransparency) return { destroy() {} };
  const id = 'lg-refr-' + seq++, f = document.createElementNS(NS, 'filter'), img = document.createElementNS(NS, 'feImage'), dm = document.createElementNS(NS, 'feDisplacementMap');
  f.setAttribute('id', id); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
  img.setAttribute('preserveAspectRatio', 'none'); img.setAttribute('result', 'map');
  dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'map'); dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G');
  f.appendChild(img); f.appendChild(dm); getDefs().appendChild(f);
  const build = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h) return;
    const rad = Math.min(h / 2, w / 2), rim = Math.max(8, h * (o.rim ?? 0.26)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d')!, d = x.createImageData(w, h), a = d.data, hx = w / 2 - rad, hy = h / 2 - rad;
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const cx = px + 0.5 - w / 2, cy = py + 0.5 - h / 2, qx = Math.abs(cx) - hx, qy = Math.abs(cy) - hy;
      let nx = 0, ny = 0, dist: number;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; dist = rad - l; nx = (qx / l) * Math.sign(cx); ny = (qy / l) * Math.sign(cy); }
      else if (qx > qy) { dist = rad - qx; nx = Math.sign(cx); } else { dist = rad - qy; ny = Math.sign(cy); }
      const t = Math.min(1, Math.max(0, 1 - dist / rim)), m = dist < 0 ? 0 : t * t * t, i = (py * w + px) * 4;
      a[i] = 128 - nx * m * 127; a[i + 1] = 128 - ny * m * 127; a[i + 2] = 128; a[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    for (const e of [f, img]) { e.setAttribute('x', '0'); e.setAttribute('y', '0'); e.setAttribute('width', String(w)); e.setAttribute('height', String(h)); }
    img.setAttribute('href', c.toDataURL()); dm.setAttribute('scale', String(Math.round(h * (o.scale ?? 0.9))));
    el.style.backdropFilter = 'url(#' + id + ') blur(' + (o.blur ?? 8) + 'px) saturate(' + (o.saturate ?? 1.1) + ')';
  };
  build();
  let to: ReturnType<typeof setTimeout> | undefined, ro: ResizeObserver | null = null;
  if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { clearTimeout(to); to = setTimeout(build, 120); }); ro.observe(el); }
  return { destroy() { ro?.disconnect(); clearTimeout(to); f.remove(); el.style.backdropFilter = ''; } };
}
