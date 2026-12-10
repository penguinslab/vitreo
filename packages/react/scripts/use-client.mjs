// Marks the React entry as a client module. Only dist/index.js: the engine entry and its chunk stay callable from server code.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const file = join(dirname(fileURLToPath(import.meta.url)), "../dist/index.js");
const src = readFileSync(file, "utf8");
if (!src.startsWith('"use client";')) writeFileSync(file, `"use client";\n${src}`);
console.log("use-client: dist/index.js");
