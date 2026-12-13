/* One shape that turns into another part in three stages:
   1. the content blurs away, 2. the empty shape alone stretches, 3. the new content comes out of a blur.
   Content and shape are never mixed. The four edges move on springs of their own. */

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

class Spring {
  constructor(x) { this.x = x; this.v = 0; this.t = x; this.wait = 0; }
  step(dt, k, z) { if (this.wait > 0) { this.wait -= dt; return; } const c = 2 * z * Math.sqrt(k), a = -k * (this.x - this.t) - c * this.v; this.v += a * dt; this.x += this.v * dt; }
  get rest() { return this.wait <= 0 && Math.abs(this.v) < 1 && Math.abs(this.x - this.t) < 0.4; }
}

const DEFAULTS = {
  blur: 2, // px of blur while content leaves and arrives
  outMs: 90, // stage 1
  inMs: 200, // stage 3
  inAt: 0.6, // how far the shape must be (0..1) for stage 3 to begin
  stiff: 900, damp: 0.58, // the shape's spring (damping ratio: 1 does not overshoot)
  rise: 0.5, // how far the content moves up or down, em
  travel: { stiff: 560, damp: 0.78, lead: 24 }, // the spring for moves over 120px; shrinking edges start `lead` ms later
  snap: false, // replace on the spot, without moving (reduced motion)
};

/**
 * stage: the box the shape lives in (positioned). onStage: told 'out', 'morph', 'in' or 'idle'.
 * A state is { html, box(W, H) => { l, t, w, h }, r: number | 'pill', anchor?: 'bottom' }.
 */
export function createMorph(stage, { onStage } = {}) {
  const el = document.createElement('div'); el.className = 'mshape'; stage.appendChild(el);
  const o = { ...DEFAULTS };
  let cur = null, layer = null, old = null, raf = 0, last = 0, phase = 'idle', t0 = 0, span = 1, over = false;
  let held = false, bend = null; // pulled by a finger; the spring of the current move
  const E = { l: new Spring(0), r: new Spring(0), t: new Spring(0), b: new Spring(0), rad: new Spring(0) };
  const all = Object.values(E), atRest = () => all.every((s) => s.rest);

  function box(s) { const q = s.box(stage.clientWidth, stage.clientHeight); return { l: q.l, r: q.l + q.w, t: q.t, b: q.t + q.h, rad: s.r === 'pill' ? q.h / 2 : s.r }; }
  function sizeLayer(l, s) { const b = box(s); l.style.width = `${b.r - b.l}px`; l.style.height = `${b.b - b.t}px`; }
  function makeLayer(s) {
    const l = document.createElement('div'); l.className = 'mshape__c'; l.innerHTML = s.html;
    if (s.anchor) l.dataset.anchor = s.anchor;
    sizeLayer(l, s); el.appendChild(l); return l;
  }
  function fade(l, k, dir) { // k: 0 hidden, 1 shown. dir: -1 leaves upward, 1 arrives from below
    l.style.opacity = String(k);
    l.style.filter = k < 1 && o.blur ? `blur(${(o.blur * (1 - k)).toFixed(2)}px)` : '';
    l.style.transform = `translate(-50%, ${l.dataset.anchor === 'bottom' ? '0' : '-50%'}) translateY(${(dir * o.rise * 14 * (1 - k)).toFixed(2)}px)`;
  }
  const left = (b) => Math.abs(E.r.x - E.l.x - (b.r - b.l)) + Math.abs(E.b.x - E.t.x - (b.b - b.t));
  // stage 2: edges that grow start first and edges that shrink follow, so the shape stretches the way it goes
  function launch(b) {
    const grow = { l: b.l < E.l.x, r: b.r > E.r.x, t: b.t < E.t.x, b: b.b > E.b.x };
    bend = Math.hypot(b.l + b.r - E.l.x - E.r.x, b.t + b.b - E.t.x - E.b.x) / 2 > 120 ? o.travel : null;
    for (const k of ['l', 'r', 't', 'b']) { E[k].t = b[k]; E[k].wait = grow[k] || !bend ? 0 : bend.lead / 1000; }
    E.rad.t = b.rad; E.rad.wait = 0;
    if (o.snap) for (const s of all) { s.x = s.t; s.v = 0; s.wait = 0; }
    span = left(b) + 1;
  }
  const enter = (p) => { phase = p; onStage?.(p); };

  function go(s, instant = false) {
    const b = box(s); held = false;
    if (instant || !cur) {
      for (const k in b) { E[k].x = E[k].t = b[k]; E[k].v = 0; }
      for (const c of el.querySelectorAll('.mshape__c')) c.remove();
      old = null; layer = makeLayer(s); fade(layer, 1, 1); cur = s; paint(); enter('idle'); return;
    }
    old?.remove(); // called in the middle of a change: drop what was still leaving
    const was = box(cur); over = Math.abs(was.r - was.l - b.r + b.l) + Math.abs(was.b - was.t - b.b + b.t) <= 60; // about the same size: cross-fade instead of three stages
    if (layer) layer.inert = true; // what is leaving cannot be pressed
    old = layer; cur = s; layer = null; t0 = performance.now();
    if (over) { layer = makeLayer(s); fade(layer, 0, 1); launch(b); } else for (const e of all) { e.t = e.x; e.wait = 0; }
    enter(over ? 'morph' : 'out'); kick();
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /** Same content, new size and place (the list got shorter, the window changed) */
  function fit() { if (!cur) return; if (layer) sizeLayer(layer, cur); if (phase !== 'out') launch(box(cur)); kick(); }
  /** Pulled by a finger: an offset for each edge, or null to let go */
  function hold(off) {
    if (!cur || phase === 'out') return;
    held = !!off; bend = null; const b = box(cur);
    for (const k of ['l', 'r', 't', 'b']) { E[k].t = b[k] + (off ? off[k] : 0); E[k].wait = 0; }
    kick();
  }

  function paint() {
    const w = Math.max(2, E.r.x - E.l.x), h = Math.max(2, E.b.x - E.t.x);
    el.style.translate = `${E.l.x}px ${E.t.x}px`; // not transform: a scale from outside would move it as well
    el.style.width = `${w}px`; el.style.height = `${h}px`; el.style.borderRadius = `${Math.min(E.rad.x, w / 2, h / 2)}px`;
  }
  function frame(now) {
    raf = 0; const dt = Math.min(0.032, (now - last) / 1000), k = bend ? bend.stiff : o.stiff, z = held ? 1 : bend ? bend.damp : o.damp, at = now - t0; last = now;
    for (const s of all) s.step(dt, k, z);
    if (over) {
      const q = clamp(at / o.inMs); if (old) fade(old, 1 - q, -1); fade(layer, q, 1);
      if (q >= 1 && old) { old.remove(); old = null; }
      if (q >= 1 && atRest()) { over = false; enter('idle'); }
    } else if (phase === 'out') {
      const q = clamp(at / o.outMs); if (old) fade(old, 1 - q, -1);
      if (q >= 1) { old?.remove(); old = null; launch(box(cur)); enter('morph'); }
    } else if (phase === 'morph') {
      if (clamp(1 - left(box(cur)) / span) >= o.inAt || atRest()) { t0 = now; layer = makeLayer(cur); fade(layer, 0, 1); enter('in'); }
    } else if (phase === 'in') {
      const q = clamp(at / o.inMs); fade(layer, 1 - (1 - q) ** 2, 1); if (q >= 1) enter('idle');
    }
    paint();
    if (phase !== 'idle' || !atRest()) raf = requestAnimationFrame(frame);
  }

  // the answer to a touch: a glow from the finger, and the whole shape gives and springs back
  const glow = document.createElement('div'); glow.className = 'mglow'; el.appendChild(glow);
  function press(x, y) {
    const q = el.getBoundingClientRect();
    glow.style.setProperty('--gx', `${x - q.left}px`); glow.style.setProperty('--gy', `${y - q.top}px`);
    glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    if (o.snap) return;
    el.animate([{ scale: '1 1' }, { scale: '0.9 0.86', offset: 0.3 }, { scale: '1.05 1.07', offset: 0.65 }, { scale: '1 1' }], { duration: 380, easing: 'ease-out' });
  }

  return { el, go, fit, hold, press, opts: o };
}
