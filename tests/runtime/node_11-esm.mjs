// ESM: node: + bare builtins, import.meta.url, createRequire,
// dynamic import, CJS interop, bare package via fixture
import fs from "node:fs";
import { readFileSync } from "node:fs";
import path from "path";
import os from "node:os";
import { createRequire } from "node:module";
import { result } from "./node_fixtures/esm-main.mjs";
import cjsDefault, { named } from "./node_fixtures/lib/cjs-for-esm.js";
const require = createRequire(import.meta.url);
console.log("esm-builtins", typeof fs.readFileSync,
  typeof readFileSync, path.basename("/a/b.txt"), os.platform());
console.log("import-meta", import.meta.url.startsWith("file://"),
  import.meta.url.endsWith("node_11-esm.mjs"));
console.log("fixture", result);
console.log("cjs-interop", cjsDefault.default, named);
console.log("create-require", require("./node_fixtures/lib/data.json").answer,
  typeof require("node:path").join);
const dynamic = await import("node:util");
console.log("dynamic-builtin", typeof dynamic.format);
const dynamicRel = await import("./node_fixtures/lib/esm-dep.mjs");
console.log("dynamic-relative", dynamicRel.esmValue, dynamicRel.default);
const dynamicCjs = await import("./node_fixtures/lib/util-cjs.js");
console.log("dynamic-cjs", dynamicCjs.default.name, dynamicCjs.add(1, 2));
console.log("process-global", typeof process, typeof Buffer);
