import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", engine: "src/engine/index.ts" },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  external: ["react", "react-dom", "react/jsx-runtime", "motion", "motion/react"],
  banner: { js: '"use client";' },
});
