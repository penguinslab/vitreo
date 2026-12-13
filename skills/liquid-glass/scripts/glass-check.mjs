#!/usr/bin/env node
/**
 * glass-check.mjs — checks that Liquid Glass is used the way the kit's rules say.
 *
 *   node glass-check.mjs contrast [--tokens path/to/tokens.json] [--json]
 *       Composites every glass fill over every backdrop colour and ground, in both
 *       themes, and reports the contrast of glass ink on the result.
 *
 *   node glass-check.mjs lint <file-or-dir>... [--json]
 *       Static checks on .html / .jsx / .tsx files:
 *         glass-on-glass       a glass surface inside another glass surface (chips are fine)
 *         clear-label-length   a label on Clear glass longer than three words
 *         ground-ink-on-glass  text-muted / accent text classes inside glass
 *         glass-without-backdrop  glass with no backdrop or stage among its ancestors
 *                                 (warning: the backdrop may live in another file)
 *
 * No dependencies (Node 18+). Exit code: 0 = pass, 1 = findings at error level, 2 = usage error.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/* ---------------- colour ---------------- */

function parse(c) {
  c = c.trim();
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join("");
    const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
  }
  m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1];
  }
  throw new Error(`cannot parse colour: ${c}`);
}
const over = (fg, bg) => {
  const a = fg[3];
  return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)).concat(1);
};
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function contrastReport(tokensPath) {
  const t = JSON.parse(readFileSync(tokensPath, "utf8"));
  const tok = Object.fromEntries(t.color.tokens.map((x) => [x.name, x.value]));
  const rows = [];
  for (const theme of ["light", "dark"]) {
    const unders = Object.keys(tok).filter((n) => n.startsWith("backdrop-") || n === "ground");
    for (const fill of ["glass-regular-fill", "glass-clear-fill", "glass-chip-fill"]) {
      for (const under of unders) {
        // Chips only live inside a Regular card, so they sit on the card, not on the backdrop.
        const base = fill === "glass-chip-fill"
          ? over(parse(tok["glass-regular-fill"][theme]), parse(tok[under][theme]))
          : parse(tok[under][theme]);
        const surface = over(parse(tok[fill][theme]), base);
        for (const ink of ["glass-ink", "glass-ink-muted"]) {
          const inkC = over(parse(tok[ink][theme]), surface);
          const ratio = contrast(inkC, surface);
          rows.push({ theme, fill, under, ink, ratio: +ratio.toFixed(2), pass: ratio >= 4.5 });
        }
      }
    }
  }
  return rows;
}

/* ---------------- lint ---------------- */

const GLASS = /(^|\s)(lg|lg-card|lg-nav|lg-dock|lg-btn--glass|glass|glass-regular|glass-clear)(\s|$)/;
const CLEAR = /(^|\s)(lg--clear|glass-clear|is-clear)(\s|$)/;
const CHIP = /(^|\s)(lg-chip|glass-chip)(\s|$)/;
const BACKDROP = /(^|\s)(lg-backdrop|glass-backdrop|glass-stage|stage|glass-wash)(\s|$)|data-(stage|glass-stage|backdrop)/;
const GROUND_INK = /(^|\s)(text-muted|accent|lg-muted-ground)(\s|$)/;
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const COMPONENT_GLASS = /^(GlassCard|GlassNav|GlassPanel|Dock)$/;
const COMPONENT_BACKDROP = /^(Backdrop|GlassStage|GlassProvider)$/;

function classOf(attrs) {
  const m = attrs.match(/\b(?:class|className)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*["'`]([^"'`]*)["'`]\s*\})/);
  return m ? m[1] ?? m[2] ?? m[3] ?? "" : "";
}

export function lintSource(src, file = "<input>") {
  const findings = [];
  const stack = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([A-Za-z][\w.:-]*)((?:\s+(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^}]*\})*)?)\s*(\/?)>|([^<]+)/g;
  let m;
  const lineAt = (i) => src.slice(0, i).split("\n").length;
  while ((m = re.exec(src))) {
    if (m[0].startsWith("<!--")) continue;
    if (m[5] !== undefined) {
      const text = m[5].replace(/\{[^}]*\}/g, " ").replace(/\s+/g, " ").trim();
      if (!text) continue;
      const top = stack[stack.length - 1];
      if (top && top.clear) top.text += " " + text;
      continue;
    }
    const [, close, tag, attrs = "", selfClose] = m;
    // A TypeScript generic (useState<Foo>(…), createContext<Foo>(…)) is not a tag.
    if (!close && (src[m.index + m[0].length] === "(" || /[\w$]$/.test(src.slice(Math.max(0, m.index - 1), m.index)))) continue;
    if (close) {
      const i = stack.map((s) => s.tag).lastIndexOf(tag);
      if (i >= 0) {
        for (const s of stack.splice(i)) {
          if (s.clear && s.isLabelled) {
            const words = s.text.trim().split(/\s+/).filter(Boolean);
            if (words.length > 3)
              findings.push({ rule: "clear-label-length", level: "error", file, line: s.line, msg: `Clear glass carries "${s.text.trim().slice(0, 60)}" (${words.length} words). Keep labels on Clear glass to three words or move them onto Regular glass.` });
          }
        }
      }
      continue;
    }
    const cls = classOf(attrs);
    const line = lineAt(m.index);
    const isChip = CHIP.test(cls);
    const isGlass = !isChip && (GLASS.test(cls) || COMPONENT_GLASS.test(tag));
    const isBackdrop = BACKDROP.test(cls) || BACKDROP.test(attrs) || COMPONENT_BACKDROP.test(tag);
    const inGlass = stack.some((s) => s.glass);
    const inBackdrop = stack.some((s) => s.backdrop);
    // On a WebGL stage, a lens inside a lens is drawn in a second pass that bends the outer lens's image, so it is allowed.
    const isLens = /\bdata-lens\b/.test(attrs);
    const stagedNest = isLens && stack.some((s) => s.glass && s.lens) && stack.some((s) => s.stage);
    if (isGlass && inGlass && !stagedNest && !/data-allow-nested/.test(attrs))
      findings.push({ rule: "glass-on-glass", level: "error", file, line, msg: `<${tag}> is glass inside glass. Nest rows as chips (lg-chip), not another glass surface.` });
    // Fixed bars (nav, dock, tab bar) float over whatever scrolls beneath them, so they need no backdrop ancestor.
    const fixedBar = /^(nav|header|footer)$/i.test(tag) || /(^|\s)(lg-nav|lg-dock|nav|dock|tabbar|tab-bar)(\s|$)/.test(cls);
    if (isGlass && !inBackdrop && !isBackdrop && !fixedBar)
      findings.push({ rule: "glass-without-backdrop", level: "warning", file, line, msg: `<${tag}> is glass with no backdrop or stage above it in this file. Glass is a layer, never a ground: give it colour or imagery behind, or use an opaque raised surface.` });
    if (inGlass && GROUND_INK.test(cls))
      findings.push({ rule: "ground-ink-on-glass", level: "error", file, line, msg: `<${tag}> uses a ground text colour (${cls.match(GROUND_INK)[2]}) on glass. Use glass-ink / glass-ink-muted.` });
    if (selfClose || VOID.has(tag.toLowerCase())) continue;
    stack.push({ tag, lens: isLens, stage: /(^|\s)stage(\s|$)|data-stage/.test(cls + " " + attrs), glass: isGlass, backdrop: isBackdrop, clear: CLEAR.test(cls), isLabelled: CLEAR.test(cls), text: "", line });
  }
  return findings;
}

function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const n of readdirSync(p)) if (!n.startsWith(".") && n !== "node_modules" && n !== "dist") walk(join(p, n), out);
  } else if ([".html", ".jsx", ".tsx"].includes(extname(p))) out.push(p);
  return out;
}

/* ---------------- cli ---------------- */

function main(argv) {
  const [cmd, ...rest] = argv;
  const json = rest.includes("--json");
  const args = rest.filter((a) => a !== "--json");
  if (cmd === "contrast") {
    const i = args.indexOf("--tokens");
    const path = i >= 0 ? args[i + 1] : resolve(here, "../tokens.json");
    const rows = contrastReport(path);
    if (json) console.log(JSON.stringify(rows, null, 2));
    else for (const r of rows) console.log(`${r.pass ? "ok  " : "FAIL"} ${r.theme.padEnd(5)} ${r.ink.padEnd(15)} on ${r.fill.padEnd(18)} over ${r.under.padEnd(14)} ${r.ratio}:1`);
    return rows.every((r) => r.pass) ? 0 : 1;
  }
  if (cmd === "lint") {
    if (!args.length) return usage();
    const files = args.flatMap((a) => walk(resolve(a)));
    const all = files.flatMap((f) => lintSource(readFileSync(f, "utf8"), f));
    if (json) console.log(JSON.stringify(all, null, 2));
    else {
      for (const f of all) console.log(`${f.level === "error" ? "error  " : "warning"} ${f.file}:${f.line} [${f.rule}] ${f.msg}`);
      console.log(`${files.length} file(s), ${all.filter((f) => f.level === "error").length} error(s), ${all.filter((f) => f.level !== "error").length} warning(s)`);
    }
    return all.some((f) => f.level === "error") ? 1 : 0;
  }
  return usage();
}
function usage() {
  console.error("usage: glass-check.mjs contrast [--tokens tokens.json] [--json]\n       glass-check.mjs lint <file-or-dir>... [--json]");
  return 2;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
