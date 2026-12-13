// Copies the built React layer (packages/react/dist) into dist/react so one package serves "@penguinslab/vitreo" and "@penguinslab/vitreo/react".
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "../react/dist");
if (!existsSync(join(from, "index.js"))) {
  console.error("bundle-react: packages/react/dist is missing; build @vitreo/react-src first (pnpm -r build does this).");
  process.exit(1);
}
rmSync(join(root, "dist/react"), { recursive: true, force: true });
cpSync(from, join(root, "dist/react"), { recursive: true });
console.log("bundle-react: dist/react");
