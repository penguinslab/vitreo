import { test } from "node:test";
import assert from "node:assert/strict";
import { lintSource, contrast } from "./glass-check.mjs";

const rules = (src) => lintSource(src).map((f) => f.rule).sort();

test("glass inside glass is an error, chips inside a card are fine", () => {
  assert.deepEqual(rules('<div class="lg-backdrop"><div class="lg lg-card"><div class="lg lg-card">x</div></div></div>'), ["glass-on-glass"]);
  assert.deepEqual(rules('<div class="lg-backdrop"><div class="lg lg-card"><div class="lg-chip">row</div></div></div>'), []);
});

test("a lens inside a lens on a stage is allowed", () => {
  assert.deepEqual(rules('<section class="stage"><div class="glass" data-lens><button class="glass" data-lens>⋯</button></div></section>'), []);
});

test("Clear glass labels stop at three words", () => {
  assert.deepEqual(rules('<div class="lg-backdrop"><a class="lg lg--clear">How it works</a></div>'), []);
  assert.deepEqual(rules('<div class="lg-backdrop"><a class="lg lg--clear">See how it works</a></div>'), ["clear-label-length"]);
});

test("ground text colours on glass are errors", () => {
  assert.deepEqual(rules('<div class="lg-backdrop"><div class="lg lg-card"><p className="text-muted">x</p></div></div>'), ["ground-ink-on-glass"]);
});

test("glass with no backdrop warns, fixed bars do not", () => {
  assert.deepEqual(rules('<div class="lg lg-card">x</div>'), ["glass-without-backdrop"]);
  assert.deepEqual(rules('<nav class="lg lg--clear lg-nav">Menu</nav>'), []);
});

test("TypeScript generics are not tags; closing tags after words still close", () => {
  assert.deepEqual(rules('const C = createContext<GlassCard>(null);'), []);
  assert.deepEqual(rules('<div class="lg-backdrop"><div class="lg lg-card">text</div><span class="lg lg--clear">Go</span></div>'), []);
});

test("contrast matches WCAG reference values", () => {
  assert.equal(contrast([0, 0, 0, 1], [1, 1, 1, 1]).toFixed(1), "21.0");
  assert.equal(contrast([1, 1, 1, 1], [1, 1, 1, 1]).toFixed(1), "1.0");
});
