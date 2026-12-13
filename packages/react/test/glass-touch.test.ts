/** Press physics are visual numbers: when broken, nothing fails, things just feel off. These tests pin the intended properties. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { PRESS_GROW_PX, PRESS_SCALE_MAX, STRETCH_MAX_PX, pressAxis, pressTarget, rubberband, springCoef } from "../src/engine/glass-press";
import { lightDir } from "../src/engine/glass-canvas";
import { PKG } from "./helpers";

describe("rubberband", () => {
  it("keeps moving with more pull but never passes the limit (resistance, not a hard stop)", () => {
    const a = rubberband(10, 7),
      b = rubberband(40, 7),
      c = rubberband(400, 7);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(7);
    expect(b - a).toBeGreaterThan(rubberband(70, 7) - b);
  });
  it("keeps the sign; 0 stays 0", () => {
    expect(rubberband(-25, 7)).toBeCloseTo(-rubberband(25, 7));
    expect(rubberband(0, 7)).toBe(0);
  });
});

describe("press swell (per axis)", () => {
  it("the edge moves out by PRESS_GROW_PX for any side length", () => {
    for (const len of [80, 120, 300]) expect(((pressAxis(len) - 1) * len) / 2).toBeCloseTo(PRESS_GROW_PX);
  });
  it("small circles stop at 1.14x (44px does not become 1.23x)", () => {
    expect(pressAxis(44)).toBe(1.14);
  });
  it("a wide pill (90x44) does not over-swell its long side", () => {
    const t = pressTarget(90, 44, 0, 0);
    expect(((t.sx - 1) * 90) / 2).toBeCloseTo(PRESS_GROW_PX);
    expect(((t.sy - 1) * 44) / 2).toBeLessThanOrEqual(PRESS_GROW_PX);
  });
});

describe("pressTarget (stretch when dragged)", () => {
  it("stretches along the drag and thins across it", () => {
    const rest = pressTarget(120, 120, 0, 0);
    const pulled = pressTarget(120, 120, 60, 0);
    expect(pulled.sx).toBeGreaterThan(rest.sx);
    expect(pulled.sy).toBeLessThan(rest.sy);
    expect(pulled.tx).toBeGreaterThan(0);
    expect(pulled.ty).toBe(0);
  });
  it("never exceeds PRESS_SCALE_MAX", () => {
    for (const [dx, dy] of [
      [60, 0],
      [-50, -30],
      [300, 300],
    ]) {
      const t = pressTarget(56, 56, dx, dy);
      expect(t.sx).toBeLessThanOrEqual(PRESS_SCALE_MAX);
      expect(t.sy).toBeLessThanOrEqual(PRESS_SCALE_MAX);
    }
  });
  it("offset never exceeds STRETCH_MAX_PX", () => {
    expect(Math.abs(pressTarget(56, 56, 2000, -2000).tx)).toBeLessThan(STRETCH_MAX_PX);
  });
});

describe("springCoef (same spring model as motion)", () => {
  it("bounce 0 is critically damped (c = 2√k)", () => {
    const { k, c } = springCoef(0, 0.3);
    expect(c).toBeCloseTo(2 * Math.sqrt(k));
  });
});

describe("rim light", () => {
  it("default direction is a unit vector from the top left", () => {
    const [x, y] = lightDir(0);
    const l = Math.hypot(0.45, 1);
    expect(x).toBeCloseTo(-0.45 / l);
    expect(y).toBeCloseTo(-1 / l);
    expect(Math.hypot(...lightDir(1.2))).toBeCloseTo(1);
  });
});

/*
 * The light does not follow device tilt: hand jitter alone would redraw every glass shadow and blur (~15x CPU at
 * rest), and an open sensor costs battery. No source file may listen to motion sensors.
 */
describe("no motion sensors", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  walk(join(PKG, "src"));
  it("scans something", () => {
    expect(files.some((f) => f.endsWith("GlassProvider.tsx"))).toBe(true);
  });
  it("nothing listens to deviceorientation / devicemotion", () => {
    const hits = files.filter((f) => /deviceorientation|devicemotion|DeviceOrientationEvent|DeviceMotionEvent/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
