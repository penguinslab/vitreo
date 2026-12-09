/**
 * Lightning CSS (inside Tailwind) drops the unprefixed `backdrop-filter` when it comes before
 * `-webkit-backdrop-filter`, leaving Chromium without blur. Every unprefixed declaration must directly follow a
 * prefixed one with the same value. Checked in the source theme and in the compiled stylesheet.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { PKG, readRaw, stripComments } from "./helpers";

function decls(css: string) {
  return [...stripComments(css).matchAll(/(-webkit-backdrop-filter|backdrop-filter)\s*:\s*([^;}]+)[;}]/g)].map((m) => ({
    prop: m[1],
    value: m[2].trim(),
  }));
}

describe("backdrop-filter order in theme.css", () => {
  const D = decls(readRaw("src/styles/theme.css"));
  it("finds the declarations", () => {
    expect(D.filter((d) => d.prop === "backdrop-filter").length).toBeGreaterThanOrEqual(4);
  });
  it("every unprefixed declaration follows a prefixed one with the same value", () => {
    const bad: string[] = [];
    D.forEach((d, i) => {
      if (d.prop !== "backdrop-filter") return;
      const prev = D[i - 1];
      if (!prev || prev.prop !== "-webkit-backdrop-filter" || prev.value !== d.value) bad.push(d.value);
    });
    expect(bad).toEqual([]);
  });
  it("no prefixed declaration lacks its unprefixed partner", () => {
    const bad: string[] = [];
    D.forEach((d, i) => {
      if (d.prop !== "-webkit-backdrop-filter") return;
      const next = D[i + 1];
      if (!next || next.prop !== "backdrop-filter" || next.value !== d.value) bad.push(d.value);
    });
    expect(bad).toEqual([]);
  });
});

describe.runIf(existsSync(join(PKG, "dist/styles.css")))("compiled styles.css keeps the unprefixed blur", () => {
  it(".glass-surface has backdrop-filter", () => {
    const css = readRaw("dist/styles.css");
    const rule = css.match(/\.glass-surface\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/[;{]backdrop-filter:blur\(var\(--glass-blur\)\)/);
  });
});
