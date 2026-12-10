#!/usr/bin/env node
// Checks the package that would go to npm, before it goes. A version on npm cannot be taken back,
// so this runs on every pull request and again in the release workflow before the version is staged.
//
//   node scripts/release-check.mjs            # pull requests: pack, inspect, install, type-check
//   node scripts/release-check.mjs --release  # also: the version is new, newer than latest, and the denylist is set
//
// Run `pnpm build` first. The report goes to stdout and, in GitHub Actions, to the job summary.
// VITREO_DENYLIST (a repository secret) holds words that must never ship: one per line or comma-separated,
// matched case-insensitively. It is a secret so that the words themselves are not published.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const RELEASE = process.argv.includes("--release");
const ROOT = new URL("..", import.meta.url).pathname;
const PKG_DIR = join(ROOT, "packages/core");
const pkg = JSON.parse(readFileSync(join(PKG_DIR, "package.json"), "utf8"));

// Only these may be in the tarball. Anything else (tests, TypeScript sources, dotfiles) fails the check.
const ALLOWED = [
  /^package\.json$/, /^README\.md$/, /^LICENSE$/, /^THIRD_PARTY_NOTICES\.md$/,
  /^dist\/[\w/.-]+\.(js|js\.map|d\.ts|css)$/,
  /^src\/[\w-]+\.css$/, /^src\/tokens\.json$/,
];
// Growth beyond these needs a deliberate change here (0.1.1: 21 files, 829 kB unpacked).
const MAX_FILES = 40;
const MAX_UNPACKED = 1_200_000;
// Addresses that may appear in the package.
const ALLOWED_EMAILS = [/@users\.noreply\.github\.com$/i, /^noreply@/i];

const SECRET_PATTERNS = [
  [/npm_[A-Za-z0-9]{36}/, "npm token"],
  [/gh[pousr]_[A-Za-z0-9]{36,}/, "GitHub token"],
  [/github_pat_[A-Za-z0-9_]{40,}/, "GitHub token"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/sk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/, "API key"],
  [/xox[abprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
];
const PATH_PATTERNS = [
  [/\/Users\/[A-Za-z0-9._-]+/, "macOS home path"],
  [/\/home\/(?!runner\b)[A-Za-z0-9._-]+/, "Linux home path"],
  [/[A-Za-z]:\\Users\\/, "Windows home path"],
];

const failures = [];
const notes = [];
const fail = (msg) => failures.push(msg);
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// 1. Pack exactly what would be published.
const work = mkdtempSync(join(tmpdir(), "vitreo-release-check-"));
// Pack with the same npm the release workflow stages with, so the check sees the same tarball.
sh("pnpm", ["dlx", "npm@12.2.3", "pack", "--pack-destination", work], { cwd: PKG_DIR });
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
const denylist = (process.env.VITREO_DENYLIST ?? "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
if (denylist.length === 0) {
  if (RELEASE) fail("VITREO_DENYLIST is empty: set the repository secret before releasing");
  else notes.push("VITREO_DENYLIST is not set here, so the private-word scan was skipped (it is required on release).");
}
for (const f of files) {
  const text = readFileSync(join(pkgRoot, f.path), "utf8");
  for (const [re, what] of [...SECRET_PATTERNS, ...PATH_PATTERNS]) {
    const m = re.exec(text);
    if (m) fail(`${what} in ${f.path}:${lineOf(text, m.index)}`);
  }
  for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
    if (/\.(png|svg|js|css|ts)$/i.test(m[0])) continue; // file names such as icon@2x.png
    if (!ALLOWED_EMAILS.some((re) => re.test(m[0]))) fail(`email address in ${f.path}:${lineOf(text, m.index)}`);
  }
  const lower = text.toLowerCase();
  denylist.forEach((word, i) => {
    const at = lower.indexOf(word.toLowerCase());
    // The word is not printed: it would show up in public logs. Its position in the list identifies it.
    if (at >= 0) fail(`denylist entry #${i + 1} in ${f.path}:${lineOf(text, at)}`);
  });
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
writeFileSync(join(app, "package.json"), JSON.stringify({ name: "release-check-app", private: true, type: "module" }));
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

// 6. Against the registry: the version is new and newer than latest; list what changed since latest.
let latest = null;
let published = [];
try {
  const meta = await (await fetch(`https://registry.npmjs.org/${shipped.name.replace("/", "%2f")}`)).json();
  latest = meta["dist-tags"]?.latest ?? null;
  published = Object.keys(meta.versions ?? {});
} catch (e) {
  (RELEASE ? fail : (m) => notes.push(m))(`could not read the registry: ${e.message}`);
}
const newer = (a, b) => {
  const [pa, pb] = [a, b].map((v) => v.split("-")[0].split(".").map(Number));
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return false;
};
if (RELEASE) {
  if (published.includes(shipped.version)) fail(`${shipped.version} is already on the registry`);
  if (latest && !newer(shipped.version, latest)) fail(`${shipped.version} is not newer than latest ${latest}`);
}
let diff = "";
if (latest) {
  try {
    const old = join(work, "latest");
    sh("mkdir", ["-p", old]);
    const res = await fetch(`https://registry.npmjs.org/${shipped.name.replace("/", "%2f")}/-/${shipped.name.split("/").pop()}-${latest}.tgz`);
    writeFileSync(join(work, "latest.tgz"), Buffer.from(await res.arrayBuffer()));
    sh("tar", ["xzf", join(work, "latest.tgz"), "-C", old]);
    const before = new Map(walk(join(old, "package")).map((f) => [relative(join(old, "package"), f), statSync(f).size]));
    const after = new Map(files.map((f) => [f.path, f.size]));
    const rows = [];
    for (const [p, s] of after) if (!before.has(p)) rows.push(`| added | \`${p}\` | ${s} |`);
    for (const [p, s] of before) if (!after.has(p)) rows.push(`| removed | \`${p}\` | ${s} |`);
    for (const [p, s] of after) if (before.has(p) && before.get(p) !== s) rows.push(`| changed | \`${p}\` | ${before.get(p)} → ${s} |`);
    diff = rows.length ? `| | file | bytes |\n|---|---|---|\n${rows.join("\n")}` : "No file differs from the latest version.";
  } catch (e) {
    notes.push(`could not compare with ${latest}: ${e.message}`);
  }
}

// Report.
const report = [
  `## Release check: ${shipped.name}@${shipped.version}${RELEASE ? " (release)" : ""}`,
  "",
  failures.length ? `**Failed (${failures.length})**\n\n${failures.map((f) => `- ${f}`).join("\n")}` : "**Passed.**",
  "",
  `${files.length} files, ${total} bytes unpacked. Latest on the registry: ${latest ?? "none"}.`,
  ...notes.map((n) => `\n_${n}_`),
  "",
  `<details><summary>Files</summary>\n\n${files.map((f) => `- \`${f.path}\` ${f.size}`).join("\n")}\n\n</details>`,
  "",
  latest ? `### Changes since ${latest}\n\n${diff}` : "",
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(failures.length ? 1 : 0);
