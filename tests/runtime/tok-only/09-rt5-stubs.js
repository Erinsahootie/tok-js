// RT5 honest stubs + honest versions (tok-only: Bun/Deno shape
// these differently by design -- real transpiler, real
// permission model, their own version numbers).
function check(label, fn) {
  try {
    var result = fn();
    if (result && typeof result.then === "function") {
      return result.then(
        function () { console.log(label, "no-throw"); },
        function (e) { console.log(label, e.name); });
    }
    console.log(label, "no-throw");
  } catch (e) {
    console.log(label, e.name);
  }
  return Promise.resolve();
}
(async function () {
  await check("Bun.build", function () { return Bun.build({}); });
  await check("Bun.connect", function () { return Bun.connect({}); });
  await check("Transpiler-ts", function () {
    return new Bun.Transpiler({ loader: "ts" })
      .transformSync("const x: number = 1;");
  });
  await check("Transpiler-jsx", function () {
    return new Bun.Transpiler({ loader: "jsx" })
      .transformSync("const x = <div/>;");
  });
  await check("Deno.connect", function () {
    return Deno.connect({ hostname: "127.0.0.1", port: 80 });
  });
  await check("Deno.listen", function () {
    return Deno.listen({ port: 0 });
  });
  await check("Deno.dlopen", function () {
    return Deno.dlopen("libx.so", {});
  });
  await check("Deno.watchFs", function () {
    return Deno.watchFs("/tmp");
  });
  console.log("versions-honest",
    Bun.version === process.versions.tok,
    Deno.version.deno === process.versions.tok,
    Bun.revision === "tok-js-" + process.versions.tok);
  // Permission bound: local runtime, no sandbox -- revoke
  // cannot drop OS powers, state stays granted (documented).
  var status = await Deno.permissions.revoke({ name: "read" });
  console.log("permission-revoke-bound", status.state);
  var bunModule = require("bun");
  console.log("require-bun", bunModule === Bun,
    typeof bunModule.file, typeof bunModule.serve);
})();
