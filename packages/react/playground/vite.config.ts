import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const dist = (p: string) => fileURLToPath(new URL(`../dist/${p}`, import.meta.url));

// Mounts the built package (dist/), so the playground checks what consumers get, including dist/styles.css.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@penguinslab/vitreo/react/styles.css", replacement: dist("styles.css") },
      { find: /^@penguinslab\/vitreo\/react$/, replacement: dist("index.js") },
    ],
  },
  server: { port: 5199, strictPort: true },
});
