import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", engine: "src/engine/index.ts" },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  external: ["react", "react-dom", "react/jsx-runtime", "motion", "motion/react"],
  // "use client" goes on dist/index.js only (scripts/use-client.mjs). The engine entry and the shared chunk are plain
  // functions and constants: server code (e.g. a Next.js layout calling glassBootstrapScript) must be able to call them.
});
