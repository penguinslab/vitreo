import assert from "node:assert/strict";
import { test } from "node:test";
import { imageMetadata, scanText } from "./scan.mjs";

// Samples are put together here, so that this file does not trip the check it tests.
const what = (text, opts) => scanText(text, { network: true, words: [], ...opts }).map((p) => p.what);
const j = (...parts) => parts.join("");

test("finds tokens, keys and home paths", () => {
  assert.deepEqual(what(j("gh", "p_", "a".repeat(36))), ["GitHub token"]);
  assert.deepEqual(what(j("AK", "IA", "A".repeat(16))), ["AWS access key"]);
  assert.deepEqual(what(j("AI", "za", "a".repeat(35))), ["Google API key"]);
  assert.deepEqual(what(j("-----BEGIN ", "PRIVATE KEY-----")), ["private key"]);
  assert.deepEqual(what(j("/Us", "ers/someone/x")), ["macOS home path"]);
});

test("finds addresses that only work inside a network, and only those", () => {
  for (const ip of [["10", "0.0.5"], ["192", "168.1.20"], ["172", "20.0.1"], ["100", "64.0.1"], ["100", "127.9.9"]]) assert.deepEqual(what(`http://${ip.join(".")}:80/`), ["private network address"], ip.join("."));
  for (const ok of ["127.0.0.1", "8.8.8.8", "100.63.0.1", "100.128.0.1", "172.32.0.1", "1.10.0.0.5", "v10.0.0"]) assert.deepEqual(what(ok), [], ok);
  assert.deepEqual(what(j("http://", "box", ".local/")), ["private host name"]);
  assert.deepEqual(what(j("https://", "box.tail1", ".ts.net/")), ["private host name"]);
});

test("finds email addresses, but not noreply ones or file names", () => {
  assert.deepEqual(what(j("someone", "@", "example.com")), ["email address"]);
  assert.deepEqual(what(j("1+a", "@", "users.noreply.github.com noreply@anthropic.com icon@2x.png")), []);
});

test("finds denylisted words in any case, without naming them", () => {
  const found = scanText("one\nSecretName here", { words: ["other", "secretname"] });
  assert.deepEqual(found, [{ what: "denylist entry #2", line: 2 }]);
});

test("finds metadata in images", () => {
  const u32 = (n, le) => { const b = Buffer.alloc(4); le ? b.writeUInt32LE(n) : b.writeUInt32BE(n); return b; };
  const webp = (id) => Buffer.concat([Buffer.from("RIFF"), u32(0), Buffer.from("WEBP"), Buffer.from(id), u32(2, true), Buffer.from("ab")]);
  assert.deepEqual(imageMetadata(webp("EXIF")), ["EXIF"]);
  assert.deepEqual(imageMetadata(webp("VP8 ")), []);
  const png = (id) => Buffer.concat([u32(0x89504e47), u32(0), u32(2), Buffer.from(id), Buffer.from("ab"), u32(0)]);
  assert.deepEqual(imageMetadata(png("tEXt")), ["tEXt"]);
  assert.deepEqual(imageMetadata(png("IDAT")), []);
  assert.deepEqual(imageMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xda, 0, 2])), ["EXIF or XMP"]);
  assert.deepEqual(imageMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 0, 2])), []);
});
