// Run after the build: compresses the scripts and styles once, as tightly as possible, for server.js to send as they are.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const folder = path.join(import.meta.dirname, "..", ".next", "static");
let before = 0, after = 0;
for (const name of readdirSync(folder, { recursive: true })) {
  if (!/\.(js|css)$/.test(name)) continue;
  const content = readFileSync(path.join(folder, name));
  const small = brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: content.length } });
  writeFileSync(path.join(folder, `${name}.br`), small);
  before += content.length;
  after += small.length;
}
console.log(`Scripts and styles compressed: ${Math.round(before / 1024)} KB, ${Math.round(after / 1024)} KB once compressed`);
