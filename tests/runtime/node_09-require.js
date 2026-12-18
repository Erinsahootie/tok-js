// CommonJS require: relative, JSON, circular, node_modules,
// package exports, scoped, cache, __dirname/__filename
const path = require("node:path");
const util = require("./node_fixtures/lib/util-cjs.js");
console.log("relative", util.add(19, 23), util.name, util.extra);
const utilAgain = require("./node_fixtures/lib/util-cjs");
console.log("cache", utilAgain === util,
  require.cache[require.resolve("./node_fixtures/lib/util-cjs.js")] !== undefined);
const data = require("./node_fixtures/lib/data.json");
console.log("json", data.answer, data.items.join(","),
  require("./node_fixtures/lib/data.json") === data);
const circular = require("./node_fixtures/lib/circular-a.js");
console.log("circular", circular.aValue, circular.bValue, circular.fromB);
// bare specifiers resolve from the requiring file's directory;
// this file sits above node_fixtures, so require through a
// fixture-anchored createRequire for the package checks
const { createRequire } = require("node:module");
const fixtureRequire = createRequire(
  path.join(__dirname, "node_fixtures", "anchor.js"));
console.log("bare", fixtureRequire("fake-pkg").name,
  fixtureRequire("fake-pkg/sub.js"));
console.log("exports", fixtureRequire("exports-pkg"),
  fixtureRequire("exports-pkg/feature"));
console.log("scoped", fixtureRequire("@scope/scoped-pkg"));
console.log("builtin", typeof require("fs").readFileSync,
  typeof require("node:fs").readFileSync,
  require("fs") === require("node:fs"));
console.log("dirname", path.basename(__dirname),
  path.basename(__filename), typeof module, typeof exports,
  module.exports === exports, require.main === module);
console.log("resolve", path.basename(require.resolve("./node_fixtures/lib/util-cjs.js")),
  require.resolve("fs"));
try {
  require("./does-not-exist.js");
  console.log("no-throw");
} catch (e) { console.log("not-found", e.code); }
try {
  require("totally-missing-package-xyz");
  console.log("no-throw");
} catch (e) { console.log("bare-not-found", e.code); }
const builtinModules = require("node:module").builtinModules;
console.log("builtins", builtinModules.includes("fs"),
  builtinModules.includes("path"), typeof createRequire);
