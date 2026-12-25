// Round 150 (Node vm): createContext/runInContext/
// runInNewContext/isContext and Script, sandbox read/write,
// var/function declarations landing on the sandbox.
// Honest limit: no separate realm -- intrinsics are shared
// and only scanned names are bound as parameters.
const vm = require("vm");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("context", () => {
  const sandbox = { x: 1 };
  const context = vm.createContext(sandbox);
  return [vm.isContext(sandbox), context === sandbox,
    vm.runInContext("x + 1", context),
    vm.runInNewContext(
      "y = 2; var z = 3; function f() { return 4; }" +
      "[y, z, f(), typeof Math, globalThis === this]", sandbox),
    sandbox.y, sandbox.z, typeof sandbox.f];
});
t("script", () => {
  const script = new vm.Script("x * 3");
  const sandbox = { x: 5 };
  vm.createContext(sandbox);
  return [script.runInContext(sandbox),
    script.runInNewContext({ x: 2 }),
    new vm.Script("1 + 2").runInThisContext()];
});
t("runInThisContext", () => vm.runInThisContext("6 * 7"));
t("compileFunction", () => {
  const fn = vm.compileFunction("return a + b;", ["a", "b"]);
  return fn(2, 3);
});
t("isContext plain", () => [vm.isContext({}), vm.isContext(null)]);
t("sandbox isolation", () => {
  const sandbox = {};
  vm.runInNewContext("leaked = 123", sandbox);
  return [sandbox.leaked, typeof globalThis.leaked];
});
