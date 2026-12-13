/**
 * The pre-paint bootstrap and `parseGlass()` decide the same thing in two places (one is a string injected into a
 * <script>). If only one changes, only the first paint after reload looks different. Evaluate the generated string
 * and check it agrees with parseGlass.
 */
import { describe, it, expect } from "vitest";
import { GLASS_STORAGE_KEY, glassBootstrapScript, parseGlass, refractionOn, defaultGlass } from "../src/engine/glass";

function run(opts: { stored?: string | null; coarse: boolean; storageThrows?: boolean; key?: string }) {
  const attrs: Record<string, string> = {};
  const style: Record<string, string> = {};
  const localStorage = {
    getItem(key: string) {
      if (opts.storageThrows) throw new Error("unavailable");
      expect(key).toBe(opts.key ?? GLASS_STORAGE_KEY);
      return opts.stored ?? null;
    },
  };
  const window = { matchMedia: () => ({ matches: opts.coarse }) };
  const document = {
    documentElement: {
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
      style: {
        setProperty: (k: string, v: string) => {
          style[k] = v;
        },
      },
    },
  };
  new Function("localStorage", "window", "document", glassBootstrapScript(opts.key))(localStorage, window, document);
  return { ...attrs, ...style };
}

const expected = (g: ReturnType<typeof parseGlass>) => ({
  "data-blur": g.blur > 0 ? "on" : "none",
  "--glass-blur": `${g.blur}px`,
  "data-light": g.light,
  "data-motion": g.motion,
  "data-wash": g.wash,
});

const CASES: (string | null)[] = [
  null,
  "",
  "not json",
  "[]",
  "{}",
  JSON.stringify({ blur: "none" }),
  JSON.stringify({ blur: "soft", light: "off", motion: "reduced" }),
  JSON.stringify({ blur: "huge", light: 1, motion: null }),
  JSON.stringify({ refraction: "on", blur: "strong" }),
  JSON.stringify({ blur: 0 }),
  JSON.stringify({ blur: 17 }),
  JSON.stringify({ blur: 13.6 }),
  JSON.stringify({ blur: 99 }),
  JSON.stringify({ blur: -5 }),
  JSON.stringify({ blur: "12" }),
  JSON.stringify({ blur: "toString" }),
  JSON.stringify({ wash: "off" }),
  JSON.stringify({ wash: "loud" }),
];

describe("glassBootstrapScript", () => {
  for (const stored of CASES) {
    for (const coarse of [false, true]) {
      it(`stored=${stored} coarse=${coarse} matches parseGlass`, () => {
        expect(run({ stored, coarse })).toEqual(expected(parseGlass(stored, coarse)));
      });
    }
  }
  it("falls back to defaults when localStorage throws", () => {
    expect(run({ coarse: true, storageThrows: true })).toEqual({
      "data-blur": "on",
      "--glass-blur": "10px",
      "data-light": "on",
      "data-motion": "full",
      "data-wash": "on",
    });
  });
  it("reads a custom storage key", () => {
    const stored = JSON.stringify({ blur: 5 });
    expect(run({ stored, coarse: false, key: "my-app:glass" })).toEqual(expected(parseGlass(stored, false)));
  });
});

describe("stored blur values", () => {
  it("maps the named values strong / soft / none to 24 / 10 / 0", () => {
    expect(parseGlass(JSON.stringify({ blur: "strong" }), true).blur).toBe(24);
    expect(parseGlass(JSON.stringify({ blur: "soft" }), false).blur).toBe(10);
    expect(parseGlass(JSON.stringify({ blur: "none" }), false).blur).toBe(0);
  });
  it("clamps numbers to 0..24 and rounds; anything else uses the device default", () => {
    expect(parseGlass(JSON.stringify({ blur: 13.6 }), false).blur).toBe(14);
    expect(parseGlass(JSON.stringify({ blur: 99 }), false).blur).toBe(24);
    expect(parseGlass(JSON.stringify({ blur: -5 }), false).blur).toBe(0);
    expect(parseGlass(JSON.stringify({ blur: "toString" }), true).blur).toBe(10);
  });
});

describe("refractionOn", () => {
  it("is always off without HTML-in-Canvas", () => {
    expect(refractionOn({ ...defaultGlass(false), refraction: "on" }, false)).toBe(false);
  });
  it("auto is on for touch and mouse devices", () => {
    expect(refractionOn(defaultGlass(true), true)).toBe(true);
    expect(refractionOn(defaultGlass(false), true)).toBe(true);
  });
  it("off is off", () => {
    expect(refractionOn({ ...defaultGlass(true), refraction: "off" }, true)).toBe(false);
  });
  it("reduced transparency wins over on", () => {
    expect(refractionOn({ ...defaultGlass(false), refraction: "on" }, true, true)).toBe(false);
  });
  it("blur 0 wins over on", () => {
    expect(refractionOn({ ...defaultGlass(false), refraction: "on", blur: 0 }, true)).toBe(false);
  });
});
