// What must never be in anything this repository publishes. Shared by package-check.mjs (the package) and publish-check.mjs (the repository and the site).

const ALLOWED_EMAILS = [/@users\.noreply\.github\.com$/i, /^noreply@/i];

const PATTERNS = [
  [/npm_[A-Za-z0-9]{36}/, "npm token"],
  [/gh[pousr]_[A-Za-z0-9]{36,}/, "GitHub token"],
  [/github_pat_[A-Za-z0-9_]{40,}/, "GitHub token"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/AIza[0-9A-Za-z_-]{35}/, "Google API key"],
  [/sk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/, "API key"],
  [/xox[abprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/\/Users\/[A-Za-z0-9._-]+/, "macOS home path"],
  [/\/home\/(?!runner\b)[A-Za-z0-9._-]+/, "Linux home path"],
  [/[A-Za-z]:\\Users\\/, "Windows home path"],
];
// Addresses that only work inside someone's network: RFC 1918 and the shared range of RFC 6598 (carriers and VPNs). 127.0.0.1 is fine in docs.
const OCTET = "(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const PRIVATE_NETWORK = [
  [new RegExp(`(?<![\\d.])(?:10\\.${OCTET}|192\\.168|172\\.(?:1[6-9]|2\\d|3[01])|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7]))\\.${OCTET}\\.${OCTET}(?![\\d.])`), "private network address"],
  [/https?:\/\/[A-Za-z0-9-]+\.(?:local|internal|ts\.net)\b/i, "private host name"],
  [/https?:\/\/[A-Za-z0-9-]+\.[A-Za-z0-9-]+\.ts\.net\b/i, "private host name"],
];

export const denylist = (process.env.VITREO_DENYLIST ?? "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean);

const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/** Problems in one text, as "what:line". The text found is never included: reports are public logs. */
export function scanText(text, { network = false, words = denylist } = {}) {
  const found = [];
  for (const [re, what] of network ? [...PATTERNS, ...PRIVATE_NETWORK] : PATTERNS) {
    const m = re.exec(text);
    if (m) found.push({ what, line: lineOf(text, m.index) });
  }
  for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
    if (/\.(png|svg|js|css|ts)$/i.test(m[0])) continue; // file names such as icon@2x.png
    if (!ALLOWED_EMAILS.some((re) => re.test(m[0]))) found.push({ what: "email address", line: lineOf(text, m.index) });
  }
  const lower = text.toLowerCase();
  words.forEach((word, i) => {
    const at = lower.indexOf(word.toLowerCase());
    // The word is not named: its position in the list identifies it.
    if (at >= 0) found.push({ what: `denylist entry #${i + 1}`, line: lineOf(text, at) });
  });
  return found;
}

/** Metadata that photos and editors leave in an image: camera, place, author, editing history. */
export function imageMetadata(buf) {
  const has = (s) => buf.includes(Buffer.from(s, "latin1")), found = [];
  if (buf.subarray(0, 4).toString("latin1") === "RIFF") { // WebP: walk the chunks, so pixels cannot look like a name
    for (let at = 12; at + 8 <= buf.length; at += 8 + buf.readUInt32LE(at + 4) + (buf.readUInt32LE(at + 4) & 1)) {
      const id = buf.subarray(at, at + 4).toString("latin1");
      if (id === "EXIF" || id === "XMP ") found.push(id.trim());
    }
  } else if (buf.readUInt32BE(0) === 0x89504e47) { // PNG
    for (let at = 8; at + 8 <= buf.length; at += 12 + buf.readUInt32BE(at)) {
      const id = buf.subarray(at + 4, at + 8).toString("latin1");
      if (["eXIf", "tEXt", "iTXt", "zTXt"].includes(id)) found.push(id);
    }
  } else if (buf.readUInt16BE(0) === 0xffd8) { // JPEG: segments up to the start of the scan
    for (let at = 2; at + 4 <= buf.length && buf[at] === 0xff && buf[at + 1] !== 0xda; at += 2 + buf.readUInt16BE(at + 2)) {
      if (buf[at + 1] === 0xe1) found.push("EXIF or XMP");
      if (buf[at + 1] === 0xed) found.push("IPTC");
      if (buf[at + 1] === 0xfe) found.push("comment");
    }
  } else if (has("<x:xmpmeta")) found.push("XMP");
  return [...new Set(found)];
}
