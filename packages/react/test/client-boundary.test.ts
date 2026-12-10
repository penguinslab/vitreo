import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Runs on the build output (CI builds before it tests).
// The React entry is a client module; the engine must stay plain so server code can call it
// (a Next.js layout renders glassBootstrapScript() on the server).
const dist = join(__dirname, "../dist");
const firstLine = (f: string) => readFileSync(join(dist, f), "utf8").split("\n", 1)[0];

describe("client boundary in dist", () => {
  it("index.js is a client module", () => {
    expect(firstLine("index.js")).toBe('"use client";');
  });
  it("engine.js and the shared chunks are not", () => {
    const files = readdirSync(dist).filter((f) => f === "engine.js" || /^chunk-.*\.js$/.test(f));
    expect(files).toContain("engine.js");
    for (const f of files) expect(readFileSync(join(dist, f), "utf8")).not.toMatch(/^\s*["']use client["']/m);
  });
});
