/**
 * Material rules that fail silently:
 * 1. Refraction is computed only inside the rim band; the interior is sampled once.
 * 2. Normals come from a closed form (no numeric differentiation of sdRR).
 * 3. Stage glass materializes from 0; reduced motion starts at full strength.
 * 4. Pressing lights up nearby glass, only within reach.
 */
import { describe, it, expect } from "vitest";
import { FRAG, MATERIALIZE_MS, materializeStrength } from "../src/engine/glass-canvas";
import { GLOW_MAX, GLOW_REACH_PX, nearestOnRect, neighborGlow } from "../src/engine/glass-press";
import { read, readRaw } from "./helpers";

describe("refraction shader", () => {
  it("reads the interior once and moves on", () => {
    expect(FRAG).toMatch(/if \(t <= 0\. && e >= 1\.8\) \{[\s\S]*?L = scene\(px, lod\);[\s\S]*?continue;\s*\}/);
  });
  it("uses the closed-form normal (nRR), not numeric differentiation", () => {
    expect(FRAG).toMatch(/vec2 n = nRR\(/);
    expect(FRAG).not.toMatch(/sdRR\(p\s*[+-]\s*vec2/);
  });
  it("scales bend, rim light and rim shade by the materialize strength (Q.w)", () => {
    expect(FRAG).toMatch(/float k = Q\.w;/);
    expect(FRAG).toMatch(/pow\(t, 2\.4\) \* k/);
    expect(FRAG).toMatch(/smoothstep\(1\.8, 0\., e\) \* k/);
  });
  it("does not magnify (samples straight under the press)", () => {
    expect(FRAG).not.toMatch(/uM\[/);
  });
});

describe("materialize", () => {
  it("starts at 0 and reaches 1 at MATERIALIZE_MS", () => {
    expect(materializeStrength(0)).toBe(0);
    expect(materializeStrength(MATERIALIZE_MS)).toBe(1);
    expect(materializeStrength(MATERIALIZE_MS * 10)).toBe(1);
  });
  it("increases monotonically and front-loads (ease-out)", () => {
    let prev = -1;
    for (let t = 0; t <= MATERIALIZE_MS; t += 16) {
      const k = materializeStrength(t);
      expect(k).toBeGreaterThanOrEqual(prev);
      prev = k;
    }
    expect(materializeStrength(MATERIALIZE_MS / 2)).toBeGreaterThan(0.8);
  });
  it("reduced motion starts at full strength", () => {
    expect(materializeStrength(0, true)).toBe(1);
  });
  it("the stage derives strength from the registration time and passes it as Q.w", () => {
    const stage = read("src/providers/GlassStage.tsx");
    expect(stage).toMatch(/materializeStrength\(now - \(bornAt\.get\(el\) \?\? 0\), reduced\)/);
    expect(stage).toMatch(/Q\.set\(\[entry\.frost, entry\.light \? o\.rim : 0, o\.sat, k\], n \* 4\)/);
    // Redraw when only the strength changed.
    expect(stage).toMatch(/keys\.push\([^\n]*k\.toFixed/);
    // Re-registering within the same frame keeps the birth time (no re-materialize).
    expect(read("src/providers/lens-registry.ts")).toMatch(/queueMicrotask\(\(\) => \{\s*if \(!lenses\.has\(el\)\) bornAt\.delete\(el\);/);
  });
});

describe("glow on nearby glass", () => {
  it("is strongest at the press, fades with distance, 0 beyond reach", () => {
    expect(neighborGlow(0)).toBe(GLOW_MAX);
    expect(neighborGlow(GLOW_REACH_PX / 2)).toBeCloseTo(GLOW_MAX / 4);
    expect(neighborGlow(GLOW_REACH_PX)).toBe(0);
    expect(neighborGlow(GLOW_REACH_PX * 3)).toBe(0);
    expect(neighborGlow(Number.NaN)).toBe(0);
  });
  it("is off under reduced motion (without a fade it would flicker)", () => {
    expect(read("src/engine/glass-press.ts")).toMatch(/if \(motionReduced\(\)\) return;\s*glowNeighbors\(/);
  });
  it("centres on the point of the box nearest the press", () => {
    const r = { left: 16, top: 700, width: 280, height: 64 };
    const p = nearestOnRect(r, 16 + 280 + 40, 732);
    expect(p).toEqual({ x: 296, y: 732, d: 40 });
    expect(neighborGlow(p.d)).toBeCloseTo(GLOW_MAX * (2 / 3) ** 2);
    expect(nearestOnRect(r, 100, 720).d).toBe(0);
  });
});

/*
 * Text on translucent glass must keep 4.5:1 over the worst background (the opposite colour), even with the
 * neighbour glow lit. Values are read from theme.css, not copied, so thinning the fill without re-measuring fails.
 */
describe("text on translucent glass", () => {
  const css = readRaw("src/styles/theme.css");
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const over = (fg: number[], a: number, bg: number[]) => fg.map((c, i) => c * a + bg[i] * (1 - a));
  const ratio = (x: number[], y: number[]) => {
    const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p);
    return (a + 0.05) / (b + 0.05);
  };
  const block = (sel: RegExp) => {
    const m = css.match(sel);
    if (!m) throw new Error("glass fill block not found");
    return m[1];
  };
  const rgba = (src: string, name: string) => {
    const m = src.match(new RegExp(`--${name}: rgb\\((\\d+) (\\d+) (\\d+) / ([\\d.]+)\\)`));
    if (!m) throw new Error(`cannot read --${name}`);
    return { c: [+m[1], +m[2], +m[3]], a: +m[4] };
  };
  // Unselected tab-bar text in apps is fg at 94%; the weakest text we expect on floating glass.
  const TEXT_MIX = 0.94;
  const cases = [
    { name: "dark", src: block(/\n:root \{\n  --glass-fill([\s\S]*?)\n\}/), fg: [255, 255, 255], behind: [255, 255, 255] },
    { name: "light", src: block(/\nhtml\[data-theme="light"\] \{\n  --glass-fill([\s\S]*?)\n\}/), fg: [9, 9, 11], behind: [0, 0, 0] },
  ];
  for (const k of cases) {
    it(`${k.name}: >= 4.5:1 over the worst background, glow on or off`, () => {
      const fill = rgba("--glass-fill" + k.src, "glass-fill");
      const light = rgba("--glass-fill" + k.src, "glass-light");
      for (const glow of [0, GLOW_MAX]) {
        const ground = over(light.c, light.a * glow, over(fill.c, fill.a, k.behind));
        expect(ratio(over(k.fg, TEXT_MIX, ground), ground)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

describe("long-press lens", () => {
  it("only the toggle knob and the segmented pill use long press", () => {
    expect(read("src/components/Toggle.tsx")).toMatch(/const held = useLongPress\(press\) !== null;/);
    expect(read("src/components/Segmented.tsx")).toMatch(/const held = useLongPress\(press && !drag\) !== null;/);
  });
  it("the segmented pill turns into glass and magnifies the label under it", () => {
    const seg = read("src/components/Segmented.tsx");
    expect(seg).toMatch(/usePressLens\(pill, drag \|\| held\)/);
    expect(seg).toMatch(/pill \$\{drag \|\| held \? "glass-lens" : ""\}/);
    expect(seg).toMatch(/held && i === showAt \? "lens-zoom" : ""/);
    expect(readRaw("src/styles/theme.css")).toMatch(/\.seg button\.lens-zoom \{ transform: scale\(1\.18\); \}/);
  });
  it("no long-press lens under reduced motion", () => {
    expect(read("src/providers/GlassProvider.tsx")).toMatch(/return active && !reduced \? since : null;/);
  });
});
