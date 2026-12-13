import { describe, expect, it } from 'vitest';
import { SPRING, fixedSteps, jellyTarget, lensParams, materialize, sdRoundBox, smoothMin, springStep, STEP_MS, tossStep } from '../src/math';
import { EFFECT_GLSL, LENS_EFFECTS, effectIndex } from '../src/effects';

describe('springStep', () => {
  it('uses stiffness 210 and damping 13 by default', () => {
    expect(SPRING).toEqual({ stiffness: 210, damping: 13 });
    const [x, v] = springStep(0, 0, 1);
    expect(v).toBeCloseTo(210 / 60, 10);
    expect(x).toBeCloseTo(210 / 3600, 10);
  });
  it('overshoots (underdamped) and settles on the target', () => {
    let x = 0, v = 0, peak = 0;
    for (let i = 0; i < 240; i++) { [x, v] = springStep(x, v, 1); peak = Math.max(peak, x); }
    expect(peak).toBeGreaterThan(1.05);
    expect(x).toBeCloseTo(1, 3);
    expect(Math.abs(v)).toBeLessThan(1e-3);
  });
  it('higher damping overshoots less', () => {
    const run = (damping: number) => { let x = 0, v = 0, p = 0; for (let i = 0; i < 240; i++) { [x, v] = springStep(x, v, 1, { damping }); p = Math.max(p, x); } return p; };
    expect(run(26)).toBeLessThan(run(13));
  });
});

describe('smoothMin', () => {
  it('equals min when the two are further apart than k', () => {
    expect(smoothMin(10, 50, 30)).toBe(10);
    expect(smoothMin(50, 10, 30)).toBe(10);
  });
  it('dips below min near each other, by k/4 when equal', () => {
    expect(smoothMin(20, 20, 30)).toBeCloseTo(20 - 30 / 4, 10);
    expect(smoothMin(20, 25, 30)).toBeLessThan(20);
  });
  it('two circles 10px apart (k=30) fuse: the midpoint is inside the field', () => {
    // circles of radius 40 centred at x = -45 and x = +45 (gap 10px)
    const d = (x: number) => smoothMin(sdRoundBox(x + 45, 0, 40, 40, 40), sdRoundBox(x - 45, 0, 40, 40, 40), 30);
    expect(sdRoundBox(45, 0, 40, 40, 40)).toBeCloseTo(5, 6);
    expect(d(0)).toBeLessThan(0);
  });
  it('at a 20px gap the bridge is growing (field dips below the plain minimum); far apart nothing changes', () => {
    const near = smoothMin(sdRoundBox(50, 0, 40, 40, 40), sdRoundBox(-50, 0, 40, 40, 40), 30);
    expect(near).toBeLessThan(10);
    expect(near).toBeGreaterThan(0);
    // a point on the inner rim of one of two circles 160px apart: the other is far, so the rim stays put
    const far = smoothMin(sdRoundBox(-80 + 120, 0, 40, 40, 40), sdRoundBox(-80 - 120, 0, 40, 40, 40), 30);
    expect(far).toBe(0);
  });
});

describe('sdRoundBox', () => {
  it('is negative inside, zero on the edge, positive outside', () => {
    expect(sdRoundBox(0, 0, 50, 20, 8)).toBeCloseTo(-20, 10);
    expect(sdRoundBox(50, 0, 50, 20, 8)).toBeCloseTo(0, 10);
    expect(sdRoundBox(60, 0, 50, 20, 8)).toBeCloseTo(10, 10);
  });
});

describe('lensParams', () => {
  it('caps the bevel at 22px for large lenses (factor 1)', () => {
    expect(lensParams(400, 260)).toEqual({ bevel: 22, refraction: 27.5 });
  });
  it('uses short side / 2.6 for small lenses', () => {
    const p = lensParams(120, 52);
    expect(p.bevel).toBeCloseTo(52 / 2.6, 10);
    expect(p.refraction).toBeCloseTo((52 / 2.6) * 1.25, 10);
  });
  it('multiplies by the bevel factor: min(22, short/2.6) * k', () => {
    expect(lensParams(400, 400, 1.6).bevel).toBeCloseTo(22 * 1.6, 10);
    expect(lensParams(40, 40, 0.6).bevel).toBeCloseTo((40 / 2.6) * 0.6, 10);
    expect(lensParams(60, 60, 0.6).bevel).toBeCloseTo(22 * 0.6, 10);
  });
  it('never exceeds half the short side', () => {
    expect(lensParams(34, 24, 1.5).bevel).toBe(12);
  });
  it('refraction is always bevel * 1.25', () => {
    for (const [w, h, k] of [[30, 30, 1], [200, 90, 1.4], [980, 600, 1], [76, 52, 0.7]]) {
      const p = lensParams(w, h, k);
      expect(p.refraction).toBeCloseTo(p.bevel * 1.25, 10);
    }
  });
});

describe('jellyTarget', () => {
  it('stretches along a horizontal drag and thins vertically', () => {
    const [tx, ty] = jellyTarget(30, 0);
    expect(tx).toBeCloseTo(1.24, 10);
    expect(ty).toBeCloseTo(0.88, 10);
  });
  it('caps recent motion at 60px (about 1.5x at most)', () => {
    expect(jellyTarget(500, 0)[0]).toBeCloseTo(1.48, 10);
  });
});

describe('materialize', () => {
  it('ramps 0 -> 1 over 0.9s with an ease-out', () => {
    expect(materialize(0)).toBe(0);
    expect(materialize(450)).toBeCloseTo(0.875, 10);
    expect(materialize(900)).toBe(1);
    expect(materialize(5000)).toBe(1);
  });
});

describe('fixedSteps', () => {
  it('runs one step per 60Hz frame and snaps small jitter', () => {
    expect(fixedSteps(0, 16.9)).toEqual({ steps: 1, acc: 0 });
  });
  it('runs half as many steps per frame at 120Hz', () => {
    const a = fixedSteps(0, STEP_MS / 2 - 2);
    expect(a.steps).toBe(0);
    const b = fixedSteps(a.acc, STEP_MS / 2 + 4);
    expect(b.steps).toBe(1);
  });
  it('never runs more than two steps after a long frame', () => {
    expect(fixedSteps(0, 500).steps).toBe(2);
  });
});

describe('tossStep', () => {
  it('slides on and slows to 37% after `friction` seconds', () => {
    let x = 0, v = 1000, hit = 0;
    for (let i = 0; i < 33; i++) { [x, v, hit] = tossStep(x, v, -1e6, 1e6); expect(hit).toBe(0); }
    expect(v).toBeCloseTo(1000 * Math.exp(-1), 6);
    expect(x).toBeGreaterThan(300);
  });
  it('bounces back from an end, keeps a share of the speed and reports the hit', () => {
    const [x, v, hit] = tossStep(99, 600, 0, 100, { bounce: 0.5 });
    expect(x).toBe(100);
    expect(v).toBeCloseTo(-hit * 0.5, 10);
    expect(hit).toBeGreaterThan(500);
    expect(tossStep(1, -600, 0, 100)[1]).toBeGreaterThan(0);
  });
  it('never leaves the range and comes to rest, even when there is no room', () => {
    for (const hi of [100, 0]) {
      let x = 0, v = 2600;
      for (let i = 0; i < 600; i++) { [x, v] = tossStep(x, v, 0, hi); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(hi); }
      expect(Math.abs(v)).toBeLessThan(1);
    }
  });
});

describe('lens effects', () => {
  it('numbers every effect as the shader does; anything unknown is plain glass', () => {
    expect(LENS_EFFECTS.map(effectIndex)).toEqual(LENS_EFFECTS.map((_, i) => i));
    expect([effectIndex(undefined), effectIndex(null), effectIndex(''), effectIndex('toString')]).toEqual([0, 0, 0, 0]);
  });
  it('has a branch in the shader for each one (the last is the else)', () => {
    for (let i = 1; i < LENS_EFFECTS.length - 1; i++) expect(EFFECT_GLSL).toContain(`(fx == ${i})`);
    expect(EFFECT_GLSL).not.toContain(`(fx == ${LENS_EFFECTS.length - 1})`);
  });
});
