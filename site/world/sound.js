/* The sounds of droplets and glass, made on the spot (no recordings). Silent until switched on. */
const NOTE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32]; // a pentatonic row: any two sound fine together

export function createSound() {
  let ctx = null, out, on = false, last = 0;
  function tone(f0, f1, rise, len, vol, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + rise);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  const S = {
    toggle() {
      on = !on;
      if (!ctx) { ctx = new AudioContext(); const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = 0.35; out.connect(c); c.connect(ctx.destination); }
      if (on) { ctx.resume(); S.ting(4); } else setTimeout(() => !on && ctx.suspend(), 600);
      return on;
    },
    /** A droplet; the larger i, the higher */
    drop(i = 0, vol = 0.5, delay = 0) { if (on) tone(NOTE[i % 12] * 0.5, NOTE[i % 12], 0.07, 0.2, vol, delay); },
    /** A tap on glass. Hits in quick succession are thinned out, so it never gets loud */
    ting(i = 0, vol = 0.3) { const n = performance.now(); if (!on || n - last < 30) return; last = n; for (const [m, v, l] of [[1, 1, 0.9], [2.76, 0.4, 0.5], [5.4, 0.18, 0.25]]) tone(NOTE[i % 12] * m, NOTE[i % 12] * m, 0.01, l, vol * v); },
  };
  return S;
}
