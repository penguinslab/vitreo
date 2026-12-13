/* Moves the pieces of glass and hands their shapes to the globe every frame.
   The panel's shape is read from the element morph.js moves (its give under a press included); pieces and the knob move on springs here.
   A piece lengthens the way it moves and wobbles back when it stops. Thrown, it slides and bounces off the screen's edges (vitreo's tossStep and SPRING). */
import { SPRING, tossStep } from '@penguinslab/vitreo';

class S { // one spring
  constructor(x = 0) { this.x = x; this.v = 0; this.t = x; }
  // a stiff spring blows up when a dropped frame makes dt large, so it advances in steps of 8ms at most
  step(dt, k, z) {
    if (this.x === this.t && this.v === 0) return;
    const n = Math.ceil(dt / 0.008), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-k * (this.x - this.t) - 2 * z * Math.sqrt(k) * this.v) * h; this.x += this.v * h; }
    if (Math.abs(this.x - this.t) < 0.002 && Math.abs(this.v) < 0.02) this.jump(this.t); // at rest it sits exactly on its target, so redrawing can end
  }
  jump(x) { this.x = this.t = x; this.v = 0; }
  get rest() { return this.x === this.t && this.v === 0; }
}
const WOBBLE = [SPRING.stiffness, SPRING.damping / (2 * Math.sqrt(SPRING.stiffness))], EDGE = 6;

/** One piece. kind: its number in globe.js; veil: how milky it is */
const drop = (kind) => ({
  kind, x: new S(), y: new S(), r: new S(), veil: new S(0.5), tint: [1, 1, 1],
  a: new S(), b: new S(), // stretch, kept at twice the angle: swinging back past zero then means stretching the other way, which is a squash
  held: false, free: false,
});

/** shape: the panel's element. kinds: one lens for each shader number. still(): reduced motion? onFrame(): just drawn. onHit(x, y, speed): a piece hit an edge.
    hole: index of the lens that pulls the others in; onEat(index): it swallowed one */
export function createGlass(globe, shape, { still, onFrame, onHit, onEat, kinds = [], hole = -1 }) {
  const solid = matchMedia('(prefers-reduced-transparency: reduce)');
  const A = drop(0), B = drop(0), lenses = kinds.map(drop), drops = [A, B, ...lenses];
  const beads = Array.from({ length: 12 }, () => ({ ...drop(0), live: false })); // droplets: small, cannot be pressed
  const H = lenses[hole], mark = { ...drop(0), base: 0, colour: [1, 1, 1] }; // mark: the landmark standing on a city
  const press = new S(0), white = new S(0.5), blur = new S(0), dotSize = Array.from({ length: globe.dots.length / 3 }, () => new S(0)), fine = [press, white, blur, ...dotSize];
  let raf = 0, last = 0, until = 0, drew = false;
  const seen = new Float32Array(512); let seenN = 0; // the last frame's shapes; nothing is drawn when they are the same

  const toHole = (x, y) => (H && H.r.t > 20 && !still() ? Math.hypot(H.x.x - x, H.y.x - y) / H.r.t : Infinity); // distance to the black hole, in its radii
  /** the hole's pull on something at (x, y): change of speed in dt. Only what already moves is pulled, so a screen at rest stays at rest */
  function pull(x, y, dt) { const q = toHole(x, y); if (q > 3) return [0, 0]; const a = (Math.min(9000, 3600 / Math.max(0.2, q * q)) * dt) / Math.max(0.2, q) / H.r.t; return [(H.x.x - x) * a, (H.y.x - y) * a]; }
  function swallow(d) { d.free = false; d.x.v = d.y.v = 0; onEat?.(lenses.indexOf(d)); }
  function move(d, dt) {
    if (d.free) { // while it is thrown
      const r = d.r.t + EDGE; let hit = 0, q = Infinity;
      if (d !== H && H && !d.safe) { const [ax, ay] = pull(d.x.x, d.y.x, dt), drag = (q = toHole(d.x.x, d.y.x)) < 1.7 ? Math.exp(-dt * 3) : 1; d.x.v = d.x.v * drag + ax; d.y.v = d.y.v * drag + ay; if (q < 0.6) return swallow(d); }
      for (const [s, max] of [[d.x, globe.W], [d.y, globe.H]]) {
        const [x, v, h] = tossStep(s.x, s.v, r, max - r, { dt }); s.x = s.t = x; s.v = v; hit = Math.max(hit, h);
        if (h > 60) d.a.v += (s === d.x ? -1 : 1) * Math.min(14, h * 0.011);
      }
      if (hit && q < 1.5) return swallow(d); // a hole in a corner: the edge keeps the piece from getting any closer
      if (hit > 60) onHit?.(d.x.x, d.y.x, hit);
      if (q > 1.7 && Math.hypot(d.x.v, d.y.v) < 10) { d.free = false; d.x.jump(d.x.x); d.y.jump(d.y.x); }
    } else { const k = d.held ? 1500 : 420, z = d.held ? 0.85 : d.r.t > 0 ? 0.56 : 1; d.x.step(dt, k, z); d.y.step(dt, k, z); } // wobbles on its way out, not on its way in
    d.r.step(dt, 420, d.r.t > 0 ? 0.5 : 1); d.veil.step(dt, 300, 1);
    const v = Math.hypot(d.x.v, d.y.v), m = still() || v < 1 ? 0 : Math.min(0.5, v * 0.00038), q = Math.atan2(d.y.v, d.x.v) * 2;
    d.a.t = m * Math.cos(q); d.b.t = m * Math.sin(q); d.a.step(dt, ...WOBBLE); d.b.step(dt, ...WOBBLE);
  }
  function moveBead(b, dt) {
    b.age += dt; const k = b.age / b.life; if (k >= 1) { b.live = false; b.r.jump(0); b.end?.(); return; }
    if (k <= 0) { b.r.jump(0); return; } // not its turn yet
    const x0 = b.x.x, y0 = b.y.x; let r = b.size * Math.sqrt(1 - k * k);
    if (b.path) { const p = b.path(k); b.x.jump(p.x); b.y.jump(p.y); r = p.on === false ? 0 : b.size * Math.min(1, k * 8, (1 - k) * 8); } else { const [ax, ay] = pull(x0, y0, dt); b.vx += ax; b.vy += ay + 900 * dt; if (toHole(x0, y0) < 0.35) { b.live = false; b.r.jump(0); return; } b.x.jump(x0 + b.vx * dt); b.y.jump(y0 + b.vy * dt); }
    b.r.jump(r); const vx = (b.x.x - x0) / dt, vy = (b.y.x - y0) / dt, m = Math.min(0.5, Math.hypot(vx, vy) * 0.0007), q = Math.atan2(vy, vx) * 2; b.a.jump(m * Math.cos(q)); b.b.jump(m * Math.sin(q));
  }
  const bead = (o) => { const b = beads.find((q) => !q.live); if (b && !still()) { b.x.jump(o.x ?? 0); b.y.jump(o.y ?? 0); b.veil.jump(o.tint ? 0.72 : 0.12); const { x, y, ...rest } = o; Object.assign(b, { live: true, age: 0, life: 0.6, tint: [1, 1, 1], apart: false, path: null, end: null, vx: 0, vy: 0, size: 8 }, rest); wake(); } };
  const clear = () => { for (const b of beads) { b.live = false; b.r.jump(0); } }; // a new flight or show takes all droplets
  const markRest = () => mark.r.rest && mark.a.rest && mark.b.rest;
  const moving = (d) => d.free || !(d.x.rest && d.y.rest && d.r.rest && d.veil.rest && d.a.rest && d.b.rest);

  const milky = (v) => v + (Math.max(v, 0.88) - v) * globe.dark; // dark space behind: whiter, so the dark icons and words stay readable
  function frame(now) {
    raf = 0; const gap = now - last, dt = Math.max(0.001, Math.min(0.032, gap / 1000)); last = now;
    if (H && (H.held || H.free)) for (const d of lenses) if (d !== H && !d.held && d.r.t > 30 && (H.held || !d.safe) && toHole(d.x.x, d.y.x) < 1.5) { d.free = true; d.safe = false; } // a hole on the move picks up what it passes
    for (const d of drops) if (moving(d)) move(d, dt);
    for (const b of beads) if (b.live) moveBead(b, dt);
    if (!markRest()) { mark.r.step(dt, 300, mark.r.t ? 0.36 : 1); mark.a.step(dt, ...WOBBLE); mark.b.step(dt, ...WOBBLE); if (still()) for (const s of [mark.r, mark.a, mark.b]) s.jump(s.t); }
    for (const s of fine) { s.step(dt, 900, 1); if (still()) s.jump(s.t); }
    dotSize.forEach((s, i) => { const v = Math.fround(Math.max(0, s.x)); if (globe.dots[i * 3 + 2] !== v) { globe.dots[i * 3 + 2] = v; globe.dirty = true; } }); // dots are 32-bit: compare after rounding, or they differ forever

    const q = shape.getBoundingClientRect(), z = solid.matches, hw = q.width / 2, hh = q.height / 2, rad = Math.min(parseFloat(shape.style.borderRadius) || 0, hw, hh);
    const list = [{ x: q.left + hw, y: q.top + hh, hw, hh, rad, kind: 0, frost: blur.x, bend: 24, rim: Math.min(20, hh), tint: [1, 1, 1], veil: z ? 1 : milky(white.x), c: 1, s: 0, sx: 1, sy: 1 }];
    for (const d of [...drops, ...beads]) {
      const r = d.r.x; if (r < 1) continue;
      const m = Math.min(0.6, Math.hypot(d.a.x, d.b.x)), th = Math.atan2(d.b.x, d.a.x) / 2;
      list.push({ x: d.x.x, y: d.y.x, hw: r, hh: r, rad: r, kind: d.kind, frost: d === B ? 0.6 : 0, bend: 28, rim: Math.min(24, r), tint: d.tint, apart: d.apart, veil: z && d.veil.t > 0.1 ? 1 : drops.includes(d) && d.veil.t > 0.3 ? milky(d.veil.x) : d.veil.x, c: Math.cos(th), s: Math.sin(th), sx: 1 + m, sy: 1 / (1 + m) });
    }
    if (mark.r.x > 2) { // it stands on its base, however it stretches
      const m = Math.min(0.6, Math.hypot(mark.a.x, mark.b.x)), th = Math.atan2(mark.b.x, mark.a.x) / 2, r = mark.r.x, tall = mark.a.x < 0 ? 1 + m : 1 / (1 + m);
      list.push({ x: mark.x.x, y: mark.base - r * 0.776 * tall, hw: r, hh: r, rad: 0, kind: 0, mark: true, frost: 0, bend: 20, rim: Math.max(6, r * 0.12), tint: mark.colour, veil: z ? 1 : 0.46, c: Math.cos(th), s: Math.sin(th), sx: 1 + m, sy: 1 / (1 + m) });
    }
    let track = [0, 0, 0, 0], knob = [0, 0, 0, 0];
    const slider = shape.querySelector('input[type="range"]');
    if (slider) { // the knob is drawn over an invisible input, which holds the value and the place
      const s = slider.getBoundingClientRect(), k = (+slider.value - +slider.min) / (+slider.max - +slider.min), cs = getComputedStyle(slider), rtl = cs.direction === 'rtl', pad = 18;
      const at = (v) => s.left + pad + (s.width - pad * 2) * (rtl ? 1 - v : v), p = press.x;
      if (+slider.closest('.mshape__c').style.opacity > 0.6) { track = [s.left + 4, s.right - 4, s.top + s.height / 2, at(0.5)]; knob = [at(k), s.top + s.height / 2, 15 + 8 * p, 10 + 6 * p]; }
    }
    let n = 0, changed = false;
    const sign = (v) => { v = Math.fround(Math.round(v * 50)); if (seen[n] !== v) { seen[n] = v; changed = true; } n++; };
    for (const p of list) for (const v of [p.x, p.y, p.hw, p.hh, p.rad, p.frost, p.veil, p.c * p.sx, p.s * p.sx, p.tint[0], p.tint[2], p.mark ? 1 : 0]) sign(v);
    for (const v of [...track, ...knob, press.x]) sign(v);
    if (n !== seenN) { seenN = n; changed = true; }

    globe.pace(drew ? gap : 0); drew = false; // changing the resolution clears the canvas, so this must come before drawing
    const ring = globe.rippling(now);
    if (changed || globe.dirty || ring) { globe.render({ list, track, knob, press: Math.max(0, Math.min(1, press.x)), flat: z, now }); until = now + 200; drew = true; onFrame?.(); }
    if (now < until || !markRest() || drops.some(moving) || beads.some((b) => b.live) || !fine.every((s) => s.rest)) raf = requestAnimationFrame(frame);
  }
  /** Call when anything moves. It queues again behind morph.js, so the panel's content and its glass land in the same frame */
  function wake() { const t = performance.now(); if (raf) cancelAnimationFrame(raf); else { last = t; drew = false; } until = Math.max(until, t + 200); raf = requestAnimationFrame(frame); }

  return {
    A, B, lenses, drops, wake,
    /** Where a piece goes. now: put it there without moving */
    put(d, x, y, r, now) { d.free = d.safe = false; for (const [s, v] of [[d.x, x], [d.y, y], [d.r, r]]) if (now || still()) s.jump(v); else { s.t = v; } wake(); },
    /** Throw, px/s. safe: the hole leaves it alone, until somebody moves the hole over it or throws it again */
    toss(d, vx, vy, safe = false) { d.safe = safe; const v = Math.hypot(vx, vy), k = v > 2600 ? 2600 / v : 1; d.held = false; if (still() || v < 80) return; d.free = true; d.x.v = vx * k; d.y.v = vy * k; wake(); },
    /** let go at rest near the hole, and it falls in */
    loosen(d) { if (d !== H && toHole(d.x.x, d.y.x) < 1.7) { d.free = true; d.safe = false; wake(); } },
    /** n droplets burst out at about speed px/s, fall and vanish */
    splash(x, y, n, speed) { for (let i = 0; i < n; i++) { const a = ((i + Math.random() * 0.7) / n) * Math.PI * 2, v = speed * (0.5 + Math.random() * 0.7); bead({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, life: 0.45 + Math.random() * 0.35, size: 5 + Math.random() * 8 }); } },
    /** A landmark springs up at (x, y), 2r tall. Without a colour, the one standing there sinks */
    raise(x, y, r, colour) { mark.x.jump(x); mark.base = y; mark.r.t = colour ? r : 0; if (colour) { mark.r.jump(0); mark.r.t = r; mark.colour = colour; if (!still()) { mark.a.x = -0.3; mark.a.v = -5; } } wake(); },
    /** keeps it on its city while the globe turns */
    carry(x, y) { if (mark.r.t) { mark.x.jump(x); mark.base = y; } },
    get mark() { const r = mark.r.t; return r ? { x: mark.x.x, y: mark.base - r * 0.78, r: r * 0.8 } : null; },
    /** it hops */
    hop() { if (mark.r.t && !still()) { mark.r.v += 420; mark.a.v -= 7; mark.b.v += (Math.random() - 0.5) * 6; wake(); } },
    /** the droplets around a landmark: petals fall, sparks burst, a fountain, things that rise, a ring that goes round */
    show(kind, tint) {
      const { x: { x: m }, base, r: { t: r } } = mark, R = Math.random, top = base - r * 1.6;
      const SHOW = {
        petals: () => { const x = m + (R() - 0.5) * r * 3.4, w = 10 + R() * 16, f = R() * 6; return { life: 1.5 + R() * 0.9, size: 5 + R() * 4, path: (k) => ({ x: x + w * Math.sin(f + k * 7), y: top - r * 0.5 + k * r * 2.3 }) }; },
        sparks: (i) => { const a = (i % 6) * 1.047 + (i > 5 ? 0.5 : 0), cx = m + (i > 5 ? 0.7 : -0.6) * r, cy = top - (i > 5 ? 0.1 : 0.35) * r, v = r * (0.75 + R() * 0.2); return { age: i > 5 ? -0.42 : -0.1, life: 0.95, size: 7 + R() * 3, path: (k) => { const e = 1 - (1 - k) ** 3; return { x: cx + Math.cos(a) * v * e, y: cy + Math.sin(a) * v * e + 60 * k * k }; } }; },
        fountain: (i) => { const s = i % 2 ? 1 : -1, w = s * r * (0.5 + (i >> 1) * 0.13), h = r * (1.9 - (i >> 1) * 0.16); return { age: -(i >> 1) * 0.11, life: 1.15, size: 8 + R() * 3, path: (k) => ({ x: m + s * r * 0.35 + w * k, y: base - 4 * h * k * (1 - k) }) }; },
        rise: (i) => { const x = m + (R() - 0.5) * r * 1.9, f = R() * 6; return { age: -i * 0.09, life: 1.4 + R() * 0.6, size: 4 + R() * 7, path: (k) => ({ x: x + 9 * Math.sin(f + k * 8), y: base - r * 0.5 - k * r * 2 }) }; },
        orbit: (i) => ({ age: -i * 0.03, life: 1.7, size: i ? 5 + (i % 3) : 11, path: (k) => { const a = -1.571 + (1 - (1 - k) ** 2) * 6.283 * 1.5 - i * 0.2, q = r * 1.15; return { x: m + Math.cos(a) * q, y: base - r * 0.8 + Math.sin(a) * q * 0.9 }; } }),
      };
      clear(); for (let i = 0; i < 12; i++) bead({ tint, apart: true, ...SHOW[kind](i) });
    },
    /** Fly along a path with a tail. path(0..1) gives { x, y, on } */
    comet(path, end) { clear(); for (let i = 0; i < 7; i++) bead({ age: -i * 0.035, life: 0.75, size: 12 - i * 1.3, path: (k) => path(k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2), end: i ? null : end }); },
    /** the swell at the moment of touch */
    poke(d) { if (!still()) { d.r.v += 260; wake(); } },
    ripple(x, y, amp) { if (!still()) { globe.ripple(x, y, amp); wake(); } },
    /** The panel's material. white: how milky, blur: 2^n pixels */
    panel(w, b) { white.t = w; blur.t = b; wake(); },
    tint(d, c, veil) { if (d.veil.t !== veil || c.some((v, i) => v !== d.tint[i])) { d.tint = c; d.veil.t = veil; wake(); } },
    dot(i, k) { dotSize[i].t = k; },
    press(on) { press.t = on ? 1 : 0; wake(); },
    /** a resize clears the canvas, so draw at once instead of waiting for the next frame */
    flush() { cancelAnimationFrame(raf); last = performance.now(); drew = false; frame(last); },
    get awake() { return !!raf; },
  };
}
