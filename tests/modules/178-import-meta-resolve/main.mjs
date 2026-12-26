// Round 178: import.meta.resolve for builtins, relative
// specifiers, scheme URLs; missing bare package throws
// ERR_MODULE_NOT_FOUND. Paths printed relative to this file
// so the differential is location-independent.
console.log(typeof import.meta.resolve);
console.log(import.meta.resolve("node:fs"));
console.log(import.meta.resolve("fs"));
console.log(import.meta.resolve("data:text/javascript,1"));
const rel = import.meta.resolve("./sibling.mjs");
console.log(rel.endsWith("/178-import-meta-resolve/sibling.mjs"),
  rel.startsWith("file://"));
const up = import.meta.resolve(
  "../178-import-meta-resolve/sibling.mjs");
console.log(up === rel);
console.log(import.meta.resolve("./missing.mjs")
  .endsWith("/missing.mjs"));
try {
  import.meta.resolve("no-such-pkg-xyz");
} catch (e) {
  console.log(e.code, e.message.startsWith(
    "Cannot find package 'no-such-pkg-xyz'"));
}
