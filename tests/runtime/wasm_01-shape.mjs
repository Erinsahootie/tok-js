// RT3: WebAssembly namespace + JS API shape.
// Differential: identical stdout under tok-js/Node/Bun.
import { WA, T, TA, fmt, mod, funcType, exp, body, I32 } from "./_wasm_helper.mjs";

for (const n of ["compile", "compileStreaming", "instantiate",
                 "instantiateStreaming", "validate"])
  T("fn-" + n, () => typeof WA[n] + "/" + WA[n].length);
for (const n of ["Module", "Instance", "Memory", "Table",
                 "Global", "Tag", "Exception",
                 "CompileError", "LinkError", "RuntimeError"])
  T("ctor-" + n, () => typeof WA[n] + "/" + WA[n].name + "/" + WA[n].length);
T("jstag", () => (WA.JSTag instanceof WA.Tag) + "/" +
  Object.prototype.toString.call(WA.JSTag));
T("wa-tag", () => Object.prototype.toString.call(WA));
T("wa-global-desc", () => {
  const d = Object.getOwnPropertyDescriptor(globalThis, "WebAssembly");
  return [d.writable, d.enumerable, d.configurable].join(",");
});

// (module (func (export "add") (param i32 i32) (result i32)
//   local.get 0 local.get 1 i32.add))
const addBytes = mod({
  types: [funcType([I32, I32], [I32])],
  funcs: [[0]],
  exports: [exp("add", 0, 0)],
  code: [body([], [0x20, 0, 0x20, 1, 0x6a])],
});
T("validate", () => WA.validate(addBytes));
T("validate-bad", () => WA.validate(new Uint8Array([1, 2, 3])));
T("validate-type", () => WA.validate(42));
T("validate-ab", () => WA.validate(addBytes.buffer));
const m = new WA.Module(addBytes);
T("module-tag", () => Object.prototype.toString.call(m));
T("module-exports", () => JSON.stringify(WA.Module.exports(m)));
T("module-imports", () => JSON.stringify(WA.Module.imports(m)));
T("module-custom", () => WA.Module.customSections(m, "x").length);
T("module-ctor-type", () => new WA.Module(42));
T("module-no-new", () => WA.Module(addBytes));
const inst = new WA.Instance(m);
T("instance-tag", () => Object.prototype.toString.call(inst));
T("add", () => inst.exports.add(2, 3));
T("add-neg", () => inst.exports.add(-5, 5));
T("add-wrap", () => inst.exports.add(2147483647, 1));
T("add-fn-shape", () => inst.exports.add.name + "/" +
  inst.exports.add.length + "/" + (inst.exports.add instanceof Function));
T("exports-frozen", () => Object.isFrozen(inst.exports));
T("instance-no-new", () => WA.Instance(m));
T("instance-bad-module", () => new WA.Instance({}));

// Memory
const mem = new WA.Memory({ initial: 1, maximum: 2 });
T("mem-tag", () => Object.prototype.toString.call(mem));
T("mem-size", () => mem.buffer.byteLength);
T("mem-grow", () => mem.grow(1) + "/" + mem.buffer.byteLength);
T("mem-grow0-detaches", () => {
  const old = mem.buffer;
  mem.grow(0);
  return (old === mem.buffer) + "/" + old.byteLength;
});
T("mem-grow-past", () => mem.grow(5));
T("mem-grow-neg", () => mem.grow(-1));
T("mem-grow-frac", () => mem.grow(0.5));
T("mem-ctor-inv", () => new WA.Memory({ initial: 2, maximum: 1 }));
T("mem-ctor-missing", () => new WA.Memory({}));
T("mem-ctor-shared-nomax", () => new WA.Memory({ initial: 1, shared: true }));
T("mem-no-new", () => WA.Memory({ initial: 1 }));

// Table
const tab = new WA.Table({ initial: 2, maximum: 4, element: "anyfunc" });
T("tab-tag", () => Object.prototype.toString.call(tab));
T("tab-len", () => tab.length + "/" + tab.get(0));
tab.set(0, inst.exports.add);
T("tab-get-call", () => (tab.get(0) === inst.exports.add) + "/" + tab.get(0)(4, 5));
T("tab-set-jsfn", () => tab.set(1, function () {}));
T("tab-get-oob", () => tab.get(99));
T("tab-set-oob", () => tab.set(99, null));
T("tab-grow", () => tab.grow(1) + "/" + tab.length);
T("tab-grow-past", () => tab.grow(5));
const etab = new WA.Table({ initial: 1, element: "externref" }, "hi");
T("etab", () => etab.get(0) + "/" + etab.grow(1, 42) + "/" + etab.get(1));
T("tab-ctor-bad-elem", () => new WA.Table({ initial: 1, element: "i32" }));

// Global
const g = new WA.Global({ value: "i32", mutable: true }, 42);
T("glob", () => Object.prototype.toString.call(g) + "/" + g.value);
g.value = 1.9;
T("glob-set-trunc", () => g.value);
const g64 = new WA.Global({ value: "i64" }, 7n);
T("g64", () => g64.value);
T("g64-num-ctor", () => new WA.Global({ value: "i64" }, 7));
T("g64-immutable", () => { g64.value = 8n; });
T("glob-default", () => new WA.Global({ value: "f64" }).value);
T("glob-ext", () => new WA.Global({ value: "externref", mutable: true }, "x").value);
T("glob-bad-type", () => new WA.Global({ value: "v128" }));

// Errors
for (const n of ["CompileError", "LinkError", "RuntimeError"]) {
  const e = new WA[n]("msg");
  T("err-" + n, () => e.name + "/" + e.message + "/" + (e instanceof Error));
}

// Tag / Exception
const tag = new WA.Tag({ parameters: ["i32", "externref"] });
T("tag-tag", () => Object.prototype.toString.call(tag));
const exc = new WA.Exception(tag, [5, "hi"]);
T("exc", () => Object.prototype.toString.call(exc) + "/" + exc.is(tag) +
  "/" + exc.getArg(tag, 0) + "/" + exc.getArg(tag, 1) + "/" + typeof exc.stack);
T("exc-arg-oob", () => exc.getArg(tag, 5));
T("exc-short", () => new WA.Exception(tag, [5]));
T("exc-jstag", () => new WA.Exception(WA.JSTag, [new Error("z")]));
T("tag-empty", () => new WA.Tag({}));

// Async entry points
await TA("compile", async () => (await WA.compile(addBytes)) instanceof WA.Module);
await TA("compile-bad", () => WA.compile(new Uint8Array([1])));
await TA("compile-type", () => WA.compile(42));
await TA("instantiate-bytes", async () => {
  const r = await WA.instantiate(addBytes);
  return Object.keys(r).sort().join(",") + "/" + r.instance.exports.add(10, 20);
});
await TA("instantiate-module", async () =>
  (await WA.instantiate(m)) instanceof WA.Instance);
await TA("compile-streaming", async () => {
  const resp = new Response(addBytes, {
    headers: { "content-type": "application/wasm" },
  });
  return (await WA.compileStreaming(resp)) instanceof WA.Module;
});
await TA("compile-streaming-promise", async () => {
  const resp = Promise.resolve(new Response(addBytes, {
    headers: { "content-type": "application/wasm" },
  }));
  return (await WA.compileStreaming(resp)) instanceof WA.Module;
});
await TA("compile-streaming-ct", () => WA.compileStreaming(
  new Response(addBytes, { headers: { "content-type": "text/plain" } })));
await TA("instantiate-streaming", async () => {
  const r = await WA.instantiateStreaming(new Response(addBytes, {
    headers: { "content-type": "application/wasm" },
  }));
  return r.instance.exports.add(1, 2);
});
console.log("done:" + fmt(true));
