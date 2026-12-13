#!/usr/bin/env node
// Packs the package and checks it: what is in it, that nothing private is, and that it installs and type-checks.
//
//   pnpm build && node scripts/package-check.mjs
//
// The report goes to stdout and, in GitHub Actions, to the job summary.
// VITREO_DENYLIST (a repository secret) holds words that must never ship: one per line or comma-separated,
// matched case-insensitively. It is a secret so that the words themselves are not published.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { denylist, scanText } from "./scan.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const PKG_DIR = join(ROOT, "packages/core");
const pkg = JSON.parse(readFileSync(join(PKG_DIR, "package.json"), "utf8"));

// Only these may be in the tarball. Anything else (tests, TypeScript sources, dotfiles) fails the check.
const ALLOWED = [
  /^package\.json$/, /^README\.md$/, /^LICENSE$/, /^THIRD_PARTY_NOTICES\.md$/,
  /^dist\/[\w/.-]+\.(js|js\.map|d\.ts|css)$/,
  /^src\/[\w-]+\.css$/, /^src\/tokens\.json$/,
];
// Size budget of the package.
const MAX_FILES = 40;
const MAX_UNPACKED = 1_200_000;

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}

// 1. Pack.
const work = mkdtempSync(join(tmpdir(), "vitreo-package-check-"));
sh("pnpm", ["pack", "--pack-destination", work], { cwd: PKG_DIR });
const tarball = readdirSync(work).find((f) => f.endsWith(".tgz"));
const unpacked = join(work, "unpacked");
sh("mkdir", ["-p", unpacked]);
sh("tar", ["xzf", join(work, tarball), "-C", unpacked]);
const pkgRoot = join(unpacked, "package");
const files = walk(pkgRoot).map((f) => ({ path: relative(pkgRoot, f), size: statSync(f).size })).sort((a, b) => a.path.localeCompare(b.path));
const total = files.reduce((n, f) => n + f.size, 0);

// 2. Only expected files, within the size budget.
for (const f of files) if (!ALLOWED.some((re) => re.test(f.path))) fail(`unexpected file in the package: ${f.path}`);
if (files.length > MAX_FILES) fail(`${files.length} files (limit ${MAX_FILES})`);
if (total > MAX_UNPACKED) fail(`${total} bytes unpacked (limit ${MAX_UNPACKED})`);

// 3. Nothing private in any file, source maps included (they carry the full source and its comments).
if (denylist.length === 0) notes.push("VITREO_DENYLIST is not set here, so the private-word scan was skipped.");
for (const f of files) {
  for (const p of scanText(readFileSync(join(pkgRoot, f.path), "utf8"))) fail(`${p.what} in ${f.path}:${p.line}`);
}

// 4. package.json is complete and every export points at a file that ships.
const shipped = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8"));
for (const key of ["name", "version", "license", "repository", "author", "exports"]) if (!shipped[key]) fail(`package.json has no "${key}"`);
if (shipped.private) fail('package.json says "private": true');
const depText = JSON.stringify({ ...shipped.dependencies, ...shipped.peerDependencies, ...shipped.optionalDependencies });
if (/workspace:|link:|file:/.test(depText)) fail("a dependency uses a workspace:, link: or file: range");
const targets = [];
(function collect(v) {
  if (typeof v === "string") targets.push(v);
  else if (v && typeof v === "object") Object.values(v).forEach(collect);
})(shipped.exports);
for (const t of [...new Set(targets)]) if (!existsSync(join(pkgRoot, t))) fail(`export target missing from the package: ${t}`);

// 5. It installs into an empty project, every entry imports, and the types resolve.
const app = join(work, "app");
sh("mkdir", ["-p", app]);
writeFileSync(join(app, "package.json"), JSON.stringify({ name: "package-check-app", private: true, type: "module" }));
try {
  sh("pnpm", ["add", join(work, tarball), "react@19", "react-dom@19", "motion@12", "typescript@5", "@types/react@19", "@types/react-dom@19"], { cwd: app });
  const css = Object.keys(shipped.exports).filter((k) => /\.(css|json)$/.test(k));
  writeFileSync(join(app, "smoke.mjs"), [
    `import { existsSync } from "node:fs";`,
    `import { fileURLToPath } from "node:url";`,
    `const core = await import("${shipped.name}");`,
    `const react = await import("${shipped.name}/react");`,
    `if (Object.keys(core).length === 0 || Object.keys(react).length === 0) throw new Error("an entry exports nothing");`,
    ...css.map((k) => `if (!existsSync(fileURLToPath(import.meta.resolve("${shipped.name}${k.slice(1)}")))) throw new Error("cannot resolve ${k}");`),
  ].join("\n"));
  sh("node", ["smoke.mjs"], { cwd: app });
  writeFileSync(join(app, "types.ts"), [
    `import * as core from "${shipped.name}";`,
    `import * as react from "${shipped.name}/react";`,
    `import * as engine from "${shipped.name}/react/engine";`,
    `export const all = [core, react, engine];`,
  ].join("\n"));
  writeFileSync(join(app, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noEmit: true, module: "esnext", moduleResolution: "bundler", target: "es2022", jsx: "react-jsx", lib: ["es2022", "dom"], skipLibCheck: false, types: [] },
    files: ["types.ts"],
  }));
  sh(join(app, "node_modules/.bin/tsc"), ["-p", "."], { cwd: app });
} catch (e) {
  fail(`install, import or type check failed:\n${[e.stdout, e.stderr].filter(Boolean).join("\n").trim().split("\n").slice(-20).join("\n")}`);
}

// Report.
const report = [
  `## Package check: ${shipped.name}@${shipped.version}`,
  "",
  failures.length ? `**Failed (${failures.length})**\n\n${failures.map((f) => `- ${f}`).join("\n")}` : "**Passed.**",
  "",
  `${files.length} files, ${total} bytes unpacked.`,
  ...notes.map((n) => `\n_${n}_`),
  "",
  `<details><summary>Files</summary>\n\n${files.map((f) => `- \`${f.path}\` ${f.size}`).join("\n")}\n\n</details>`,
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(failures.length ? 1 : 0);
