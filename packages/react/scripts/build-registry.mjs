// Generates a shadcn registry from src/:
//   registry.json          index with file paths (shadcn "registry" schema)
//   registry/<name>.json   one item per file group, with the file contents inlined ("registry-item" schema)
//
// Files are flattened into one folder on install, so relative imports are rewritten to "./<basename>".
// Cross-item dependencies are full URLs, so `shadcn add <url>` works without any components.json setup.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const BASE = "https://penguinslab.github.io/vitreo/r";
const depUrl = (name) => `${BASE}/${name}.json`;
const src = join(root, "src");

const list = (dir) => readdirSync(join(src, dir)).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`);
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/** Item definitions: name → files (relative to src). Components get one item per file. */
const groups = new Map();
groups.set("glass-engine", list("engine").filter((f) => !f.endsWith("/index.ts")));
groups.set("glass-utils", list("lib"));
groups.set("glass-provider", list("providers"));
for (const f of list("components")) groups.set(kebab(basename(f, extname(f))), [f]);

const owner = new Map();
for (const [name, files] of groups) for (const f of files) owner.set(f, name);

// Basenames must be unique once flattened.
const seen = new Map();
for (const f of owner.keys()) {
  const b = basename(f);
  if (seen.has(b)) throw new Error(`duplicate basename ${b}: ${seen.get(b)} and ${f}`);
  seen.set(b, f);
}

// Only real import/export statements at the start of a line, so example code inside comments is never read as a dependency.
const IMPORT = /^(\s*(?:import|export)\s+(?:type\s+)?[\w*{}\s,$]+?\s+from\s+|\s*import\s+)(["'])([^"']+)\2/gm;
function resolveRel(fromFile, spec) {
  const base = join(dirname(fromFile), spec);
  for (const ext of [".ts", ".tsx", "/index.ts"]) {
    const cand = relative(src, join(src, base + ext)).replaceAll("\\", "/");
    if (owner.has(cand) || cand.endsWith("/index.ts")) return cand;
  }
  throw new Error(`cannot resolve ${spec} from ${fromFile}`);
}

// Every file is registry:ui on purpose: the sources import each other as "./x", so they must land in one folder.
const items = [];
for (const [name, files] of groups) {
  const npm = new Set();
  const regDeps = new Set();
  const out = [];
  for (const f of files) {
    let text = readFileSync(join(src, f), "utf8");
    text = text.replace(IMPORT, (m, kw, q, spec) => {
      if (spec.startsWith(".")) {
        const target = resolveRel(f, spec);
        if (target.endsWith("/index.ts")) throw new Error(`${f} imports a barrel (${spec}); import the module directly`);
        const dep = owner.get(target);
        if (dep !== name) regDeps.add(depUrl(dep));
        return `${kw}${q}./${basename(target, extname(target))}${q}`;
      }
      const pkgName = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      if (!["react", "react-dom"].includes(pkgName)) npm.add(pkgName);
      return m;
    });
    out.push({ path: `src/${f}`, type: "registry:ui", content: text });
  }
  items.push({
    name,
    type: "registry:ui",
    title: name,
    dependencies: [...npm].sort(),
    registryDependencies: [...regDeps, depUrl("glass-styles")].filter((d) => d !== depUrl(name)).sort(),
    files: out,
  });
}

// Styles: the Tailwind v4 theme, installed as a file the app imports from its global CSS.
items.push({
  name: "glass-styles",
  type: "registry:file",
  title: "glass-styles",
  description: 'Tailwind v4 theme, glass material and component classes. Import it from your global CSS: @import "./styles/vitreo.css";',
  dependencies: [],
  registryDependencies: [],
  files: [{ path: "src/styles/theme.css", type: "registry:file", target: "styles/vitreo.css", content: readFileSync(join(src, "styles/theme.css"), "utf8") }],
});

const outDir = join(root, "registry");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
for (const it of items) {
  writeFileSync(
    join(outDir, `${it.name}.json`),
    JSON.stringify({ $schema: "https://ui.shadcn.com/schema/registry-item.json", ...it }, null, 2) + "\n",
  );
}
writeFileSync(
  join(root, "registry.json"),
  JSON.stringify(
    {
      $schema: "https://ui.shadcn.com/schema/registry.json",
      name: "vitreo",
      homepage: "https://penguinslab.github.io/vitreo/",
      items: items.map(({ files, ...rest }) => ({ ...rest, files: files.map(({ content, ...f }) => f) })),
    },
    null,
    2,
  ) + "\n",
);
console.log(`registry: ${items.length} items → registry.json, registry/*.json`);
