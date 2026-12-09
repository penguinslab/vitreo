import { readFileSync } from "node:fs";
import { join } from "node:path";

export const PKG = join(__dirname, "..");

/** Removes JS/CSS comments while keeping string and template literals intact. */
export function stripComments(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
    } else if (c === "/" && n === "/" && src[i - 1] !== ":") {
      const end = src.indexOf("\n", i);
      i = end < 0 ? src.length : end;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

export const read = (p: string) => stripComments(readFileSync(join(PKG, p), "utf-8"));
export const readRaw = (p: string) => readFileSync(join(PKG, p), "utf-8");
