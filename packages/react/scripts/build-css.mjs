// Compiles src/styles/index.css with the Tailwind CLI into dist/styles.css and copies the Tailwind source theme to
// dist/theme.css (for apps that run Tailwind v4 themselves).
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const cli = require.resolve("@tailwindcss/cli/package.json");
const bin = join(dirname(cli), require(cli).bin.tailwindcss ?? require(cli).bin);

mkdirSync(join(root, "dist"), { recursive: true });
execFileSync(process.execPath, [bin, "-i", "src/styles/index.css", "-o", "dist/styles.css", "--minify"], {
  cwd: root,
  stdio: "inherit",
});
copyFileSync(join(root, "src/styles/theme.css"), join(root, "dist/theme.css"));
console.log("css: dist/styles.css, dist/theme.css");
