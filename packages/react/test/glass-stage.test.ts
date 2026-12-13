/**
 * Stage (HTML-in-Canvas) rules that fail silently:
 * 1. Never draw inside the `paint` event (it crashes the tab in the Chromium 147 trial); copy there, draw in rAF.
 * 2. `fixed` elements inside the stage are portalled out via Float (they get misplaced or clipped in the canvas).
 * 3. Hit testing uses the identity matrix. Passing the pixel ratio makes hit areas dpr-times too large.
 */
import { describe, it, expect } from "vitest";
import { read } from "./helpers";

describe("the stage never draws inside paint", () => {
  const src = read("src/providers/GlassStage.tsx");
  it("onPaint only uploads and schedules a draw", () => {
    const m = src.match(/const onPaint = \(\) => \{([\s\S]*?)\n    \};/);
    expect(m, "onPaint not found").not.toBeNull();
    const body = m![1];
    expect(body).toMatch(/upload\(\)/);
    expect(body).toMatch(/requestDraw\(\)/);
    expect(body).not.toMatch(/\bdraw\(\)/);
    expect(body).not.toMatch(/gl\.(drawArrays|clear)\(/);
  });
  it("paint is received via addEventListener with that handler", () => {
    expect(src).toMatch(/addEventListener\("paint", onPaint\)/);
  });
});

describe("hit testing uses the identity matrix", () => {
  const src = read("src/providers/GlassStage.tsx");
  it("updateElementGeometry gets new DOMMatrix() unscaled", () => {
    const calls = [...src.matchAll(/updateElementGeometry\(main, \{ canvasTransform: ([^}]*?) \}\)/g)].map((m) => m[1].trim());
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toBe("new DOMMatrix()");
  });
});

describe("floating parts go through Float", () => {
  for (const f of ["src/components/Modal.tsx", "src/components/GrabSheet.tsx", "src/components/DatePicker.tsx"]) {
    it(`${f} uses Float`, () => {
      const src = read(f);
      expect(src).toMatch(/import Float from "\.\.\/providers\/Float"/);
      expect(src).toMatch(/<Float(?: always)?>/);
    });
  }
  it("the stage wraps its children in InStageProvider", () => {
    expect(read("src/providers/GlassStage.tsx")).toMatch(/<InStageProvider>\{children\}<\/InStageProvider>/);
  });
});
