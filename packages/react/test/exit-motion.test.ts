/**
 * Exit motion rules:
 * 1. Glass dematerializes (blur and saturation drain), not just fades; fading alone leaves a frosted slab.
 * 2. Sheets, modals and the alert all animate a ghost when removed.
 * 3. Motion does not vary by outcome (save / delete).
 */
import { describe, it, expect } from "vitest";
import { dematerializeFrames } from "../src/engine/exit-motion";
import { read } from "./helpers";

describe("glass exits by losing its bend", () => {
  it("from the current blur to blur 0 / saturate 1", () => {
    const [a, b] = dematerializeFrames("blur(24px) saturate(1.6)");
    expect(a.backdropFilter).toBe("blur(24px) saturate(1.6)");
    expect(b.backdropFilter).toBe("blur(0px) saturate(1)");
  });
  it("surfaces without blur end the same way", () => {
    const [a, b] = dematerializeFrames("none");
    expect(a.backdropFilter).toBe(b.backdropFilter);
  });
  it("both the shrink-back and the in-place exit drain the glass", () => {
    const src = read("src/engine/exit-motion.ts");
    expect(src.match(/dematerializeFrames\((cs|getComputedStyle\(surface\))\.backdropFilter\)/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe("surfaces animate a ghost on removal", () => {
  for (const f of ["src/components/GrabSheet.tsx", "src/components/Modal.tsx", "src/components/ConfirmSheet.tsx"]) {
    it(`${f} calls useExitGhost and marks the moving surface`, () => {
      const src = read(f);
      expect(src).toMatch(/useExitGhost\(\w+, "/);
      expect(src).toMatch(/data-exit-surface="(sheet)?"/);
    });
  }
});

describe("no outcome-specific exits", () => {
  it("exit-motion has no save/delete branches", () => {
    expect(read("src/engine/exit-motion.ts")).not.toMatch(/"save"|"delete"|drainPolygon|exit-drop/);
  });
});
