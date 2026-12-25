// Round 153 (Node process/util): loadEnvFile,
// getBuiltinModule, source-maps flags,
// allowedNodeEnvironmentFlags, util.parseArgs/getCallSites.
const util = require("util");
const fs = require("fs");
const os = require("os");
const path = require("path");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.code || "", e.message); }
}
t("process shape", () => [typeof process.loadEnvFile,
  typeof process.getBuiltinModule, process.sourceMapsEnabled,
  typeof process.setSourceMapsEnabled,
  process.allowedNodeEnvironmentFlags.has("--trace-warnings"),
  process.getBuiltinModule("fs") === fs,
  process.getBuiltinModule("node:path") === path]);
t("source maps toggle", () => {
  process.setSourceMapsEnabled(true);
  const on = process.sourceMapsEnabled;
  process.setSourceMapsEnabled(false);
  return [on, process.sourceMapsEnabled];
});
t("loadEnvFile", () => {
  const file = path.join(os.tmpdir(),
    "tok-js-env-test-" + process.pid + ".env");
  fs.writeFileSync(file,
    "# comment\nTOK_TEST_A=hello\nexport TOK_TEST_B=\"quoted\"\n" +
    "TOK_TEST_A=second\n");
  delete process.env.TOK_TEST_A;
  delete process.env.TOK_TEST_B;
  process.loadEnvFile(file);
  fs.unlinkSync(file);
  return [process.env.TOK_TEST_A, process.env.TOK_TEST_B];
});
t("loadEnvFile missing", () =>
  process.loadEnvFile("/nonexistent/tok-js.env"));
t("parseArgs", () => util.parseArgs({
  args: ["--foo=bar", "-v", "x", "pos"],
  options: { foo: { type: "string" },
             verbose: { type: "boolean", short: "v" } },
  allowPositionals: true
}));
t("parseArgs multiple default", () => util.parseArgs({
  args: ["--tag=a", "--tag", "b", "--count=3"],
  options: { tag: { type: "string", multiple: true },
             count: { type: "string" },
             level: { type: "string", default: "info" } }
}));
t("parseArgs unknown", () => util.parseArgs({
  args: ["--nope"], options: {}
}));
t("getCallSites", () => util.getCallSites(2).map((site) => [
  typeof site.functionName, typeof site.scriptName,
  site.lineNumber > 0]));
