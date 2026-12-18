// Bun.$ shell + Transpiler shape (differential vs Bun)
console.log("shell-type", typeof Bun.$);
console.log("shell-text",
  JSON.stringify(await Bun.$`echo shell ${"interp"}`.text()));
console.log("shell-escape",
  JSON.stringify(await Bun.$`echo ${"a b; rm"}`.text()));
console.log("shell-pipe",
  JSON.stringify(await Bun.$`echo hello | tr a-z A-Z`.text()));
const out = await Bun.$`sh -c ${"echo out; echo err >&2; exit 2"}`
  .nothrow().quiet();
console.log("shell-nothrow", out.exitCode,
  JSON.stringify(out.stdout.toString()),
  JSON.stringify(out.stderr.toString()),
  Object.keys(out).sort().join(","));
try {
  await Bun.$`sh -c ${"exit 5"}`.quiet();
  console.log("shell-throw", "no-throw");
} catch (e) {
  console.log("shell-throw", e.name, e.exitCode);
}
console.log("shell-json",
  JSON.stringify(await Bun.$`echo ${'{"a":1}'}`.json()));
console.log("shell-env-cwd",
  JSON.stringify(await Bun.$`sh -c ${"echo $FOO; pwd"}`
    .env({ FOO: "shellenv" }).cwd("/tmp").text()));
const transpiler = new Bun.Transpiler({ loader: "ts" });
console.log("transpiler-type", typeof transpiler.transformSync,
  typeof transpiler.transform, typeof transpiler.scan,
  typeof transpiler.scanImports);
console.log("scan", JSON.stringify(
  transpiler.scan("import x from 'y'; export const z = 1;")));
console.log("scanImports", JSON.stringify(
  transpiler.scanImports(
    "import x from 'y'; const w = require('w')")));
const jsTranspiler = new Bun.Transpiler({ loader: "js" });
const transformed = jsTranspiler.transformSync("const x = 1;");
console.log("transform-js", typeof transformed,
  transformed.includes("const x"));
