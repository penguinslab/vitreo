#!/usr/bin/env node
// Checks everything that becomes public before it does: the repository, its new commits, and the built site.
// Runs on every pull request, and again right before GitHub Pages is deployed. A failure stops both.
//
//   pnpm build && node scripts/publish-check.mjs
//
// VITREO_DENYLIST (a repository secret) holds words that must never be published. See package-check.mjs, which does the same for the package.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { denylist, imageMetadata, scanText } from "./scan.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(ROOT, "site/dist");
const TEXT = new Set([".html", ".js", ".mjs", ".ts", ".tsx", ".css", ".json", ".md", ".txt", ".yml", ".yaml", ".svg", ""]);
const IMAGE = new Set([".webp", ".png", ".jpg", ".ico"]);
const MAX_FILE = 1_500_000;  // one file, bytes
const MAX_WORLD = 250_000;   // World time is one HTML file that has to open fast on a phone
// Hosts the pages may load from. Anything else would send visitors' addresses somewhere new.
const LOADS_FROM = ["fonts.googleapis.com", "fonts.gstatic.com"];

const failures = [], notes = [];
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

if (!existsSync(join(DIST, "index.html"))) { console.error("site/dist is missing: run pnpm build first"); process.exit(1); }
if (!denylist.length) notes.push("VITREO_DENYLIST is not set here, so the private-word scan was skipped.");
if (!denylist.length && process.env.REQUIRE_DENYLIST) failures.push("VITREO_DENYLIST is empty: set the repository secret");

// 1. Every file of the repository and of the site: a known type, not too large, nothing private in it.
const tracked = git("ls-files", "-z").split("\0").filter(Boolean).map((f) => join(ROOT, f)).filter(existsSync), built = walk(DIST);
for (const file of [...tracked, ...built]) {
  const name = relative(ROOT, file), ext = extname(file), size = statSync(file).size;
  for (const p of scanText(name, { network: true })) failures.push(`${p.what} in the file name ${denylist.length ? "(not shown)" : name}`);
  if (size > MAX_FILE) failures.push(`${name} is ${size} bytes (limit ${MAX_FILE})`);
  if (IMAGE.has(ext)) { for (const what of imageMetadata(readFileSync(file))) failures.push(`${what} metadata in ${name}`); }
  else if (TEXT.has(ext)) { for (const p of scanText(readFileSync(file, "utf8"), { network: true })) failures.push(`${p.what} in ${name}:${p.line}`); }
  else failures.push(`unexpected kind of file: ${name}`);
}

// 2. The new commits: who wrote them and what they say stays in the history. Squash merges keep the messages.
let commits = [];
try {
  commits = git("log", "origin/main..HEAD", "--format=%h%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x01").split("\x01").map((s) => s.trim()).filter(Boolean);
} catch { notes.push("origin/main is not available, so the commit messages were not checked."); }
for (const c of commits) { const [hash, ...rest] = c.split("\0"); for (const p of scanText(rest.join("\n"), { network: true })) failures.push(`${p.what} in commit ${hash}`); }

// 3. The pages: every local file they point at exists, and they load only from the hosts above.
let links = 0;
const pages = built.filter((f) => f.endsWith(".html"));
for (const page of pages) {
  const html = readFileSync(page, "utf8"), name = relative(DIST, page);
  const refs = [...html.matchAll(/<([a-z]+)\b[^>]*?\s(href|src|srcset)="([^"]+)"/gi)].map((m) => ({ tag: m[1].toLowerCase(), to: m[3] }));
  for (const { tag, to } of refs) {
    if (/^(#|data:|mailto:|tel:)/.test(to) || /[${]/.test(to)) continue;
    if (/^(https?:)?\/\//.test(to)) { const host = new URL(to, "https://x").hostname; if (tag !== "a" && !LOADS_FROM.includes(host) && !/rel="(canonical|alternate)"/.test(html.slice(Math.max(0, html.indexOf(to) - 80), html.indexOf(to) + to.length + 60)) && tag !== "meta") failures.push(`${name} loads from ${host}`); continue; }
    links++;
    const path = to.split(/[?#]/)[0].replace(/^\/vitreo\//, "/"), target = join(path.startsWith("/") ? DIST : dirname(page), path);
    if (!existsSync(target) || (statSync(target).isDirectory() && !existsSync(join(target, "index.html")))) failures.push(`${name} points at a file that is not there: ${to}`);
  }
}
for (const file of built.filter((f) => /\.(js|css|html)$/.test(f) && !f.includes("/skill/"))) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/(?:url\(|@import\s+|fetch\(|import\(|new (?:Image|WebSocket|EventSource|Worker)\(|sendBeacon\(|importScripts\()\s*["'`]?((?:https?|wss?):\/\/[^"'`)\s]+)/g)) {
    const host = new URL(m[1]).hostname; if (!LOADS_FROM.includes(host)) failures.push(`${relative(DIST, file)} loads from ${host}`);
  }
}

// 4. World time is one file that needs nothing else.
const world = join(DIST, "world/index.html");
if (!existsSync(world)) failures.push("world/index.html is missing");
else {
  const html = readFileSync(world, "utf8"), size = statSync(world).size;
  if (size > MAX_WORLD) failures.push(`world/index.html is ${size} bytes (limit ${MAX_WORLD})`);
  if (/<script[^>]+src=|<link[^>]+rel="?(?:stylesheet|modulepreload)/i.test(html)) failures.push("world/index.html loads another file");
}

// 5. The pictures and files the README shows are in the repository.
const readme = readFileSync(join(ROOT, "README.md"), "utf8");
for (const m of readme.matchAll(/(?:src|srcset)="([^"]+)"|\]\(([^)\s]+)\)/g)) {
  const to = (m[1] ?? m[2]).split("#")[0]; if (!to || /^https?:/.test(to)) continue;
  if (!existsSync(join(ROOT, to))) failures.push(`README.md points at a file that is not there: ${to}`);
}

const unique = [...new Set(failures)];
const report = [
  "## Publish check", "",
  unique.length ? `**Failed (${unique.length})**\n\n${unique.map((f) => `- ${f}`).join("\n")}` : "**Passed.**", "",
  `${tracked.length} files in the repository, ${built.length} in the site, ${commits.length} new commits, ${pages.length} pages, ${links} local links. Denylist: ${denylist.length ? "on" : "off"}.`,
  ...notes.map((n) => `\n_${n}_`),
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(unique.length ? 1 : 0);
