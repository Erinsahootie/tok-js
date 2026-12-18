// RT3: validation + linking rejection corpus. Every module
// here must be rejected by tok-js, Node and Bun alike
// (validate -> false, Module ctor -> CompileError), except
// the link cases noted.
import { WA, T, mod, funcType, exp, imp, body, ic, limits,
         section, name, vec, I32, I64, F64, FUNCREF,
         instantiate } from "./_wasm_helper.mjs";

function bad(label, bytes) {
  T(label, () => WA.validate(bytes) + "/" +
    (() => { try { new WA.Module(bytes); return "ok"; }
             catch (e) { return e.name; } })());
}
const raw = (arr) => new Uint8Array(arr);

bad("empty", raw([]));
bad("magic-only", raw([0, 97, 115, 109]));
bad("bad-version", raw([0, 97, 115, 109, 2, 0, 0, 0]));
bad("truncated-section", raw([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1]));
bad("section-order", raw([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(3, vec([[0]])), ...section(1, vec([funcType([], [])]))]));
bad("duplicate-section", raw([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec([funcType([], [])])),
  ...section(1, vec([funcType([], [])]))]));
bad("bad-section-id", raw([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(99, [])]));
// type mismatch in body: f64.const then i32.add
bad("body-type-mismatch", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [body([], [0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f, 0x6a])],
}));
// stack underflow
bad("stack-underflow", mod({
  types: [funcType([], [I32])], funcs: [[0]],
  code: [body([], [0x6a])],
}));
// result type mismatch
bad("result-mismatch", mod({
  types: [funcType([], [I64])], funcs: [[0]],
  code: [body([], ic(1))],
}));
// unknown local / function / label / global / memory
bad("unknown-local", mod({
  types: [funcType([], [I32])], funcs: [[0]],
  code: [body([], [0x20, 5])],
}));
bad("unknown-func", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [body([], [0x10, 9])],
}));
bad("unknown-label", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [body([], [0x02, 0x40, 0x0c, 5, 0x0b])],
}));
bad("unknown-global", mod({
  types: [funcType([], [I32])], funcs: [[0]],
  code: [body([], [0x23, 0])],
}));
bad("load-no-memory", mod({
  types: [funcType([], [I32])], funcs: [[0]],
  code: [body([], [...ic(0), 0x28, 0x02, 0x00])],
}));
bad("align-too-big", mod({
  types: [funcType([], [I32])], funcs: [[0]],
  memories: [limits(1)],
  code: [body([], [...ic(0), 0x28, 0x03, 0x00])],
}));
bad("immutable-global-set", mod({
  types: [funcType([], [])], funcs: [[0]],
  globals: [[I32, 0x00, ...ic(1), 0x0b]],
  code: [body([], [...ic(2), 0x24, 0])],
}));
bad("duplicate-export", mod({
  types: [funcType([], [])], funcs: [[0]],
  exports: [exp("a", 0, 0), exp("a", 0, 0)],
  code: [body([], [])],
}));
bad("export-oob", mod({
  exports: [exp("a", 0, 0)],
}));
bad("start-wrong-type", mod({
  types: [funcType([I32], [])], funcs: [[0]], start: 0,
  code: [body([], [])],
}));
bad("func-code-count", mod({
  types: [funcType([], [])], funcs: [[0], [0]],
  code: [body([], [])],
}));
bad("datacount-mismatch", mod({
  memories: [limits(1)], datacount: 2,
  datas: [[0x00, ...ic(0), 0x0b, ...vec([1])]],
}));
bad("memory-init-no-datacount", mod({
  types: [funcType([], [])], funcs: [[0]],
  memories: [limits(1)],
  code: [body([], [...ic(0), ...ic(0), ...ic(0),
                    0xfc, 8, 0, 0])],
  datas: [[0x01, ...vec([1])]],
}));
bad("if-no-else-mismatch", mod({
  types: [funcType([I32], [I32])], funcs: [[0]],
  code: [body([], [0x20, 0, 0x04, I32, ...ic(1), 0x0b])],
}));
bad("br-table-arity", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [body([], [
    0x02, I32, 0x02, 0x40, ...ic(0),
    0x0e, ...vec([[0]]), 1, 0x0b, ...ic(1), 0x0b, 0x1a])],
}));
bad("call-indirect-type-oob", mod({
  types: [funcType([], [])], funcs: [[0]],
  tables: [[FUNCREF, ...limits(1)]],
  code: [body([], [...ic(0), 0x11, 9, 0])],
}));
bad("ref-func-undeclared", mod({
  types: [funcType([], [FUNCREF]), funcType([], [])],
  funcs: [[0], [1]],
  code: [body([], [0xd2, 1]), body([], [])],
}));
bad("global-init-type", mod({
  globals: [[I64, 0x00, ...ic(1), 0x0b]],
}));
bad("elem-type-mismatch", mod({
  types: [funcType([], [])], funcs: [[0]],
  tables: [[0x6f, ...limits(1)]], // externref table
  elems: [[0x00, ...ic(0), 0x0b, ...vec([[0]])]],
  code: [body([], [])],
}));
bad("limits-inverted", mod({ memories: [limits(2, 1)] }));
bad("memory-too-big", mod({ memories: [limits(65537)] }));
bad("invalid-opcode", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [body([], [0xc5])],
}));
bad("trailing-body-bytes", mod({
  types: [funcType([], [])], funcs: [[0]],
  code: [[4, 0x00, 0x01, 0x0b, 0x01]],
}));
bad("bad-utf8-name", raw([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(7, vec([[1, 0xff, 0x00, 0x00]]))]));
bad("select-ref-untyped", mod({
  types: [funcType([], [FUNCREF])], funcs: [[0]],
  tables: [[FUNCREF, ...limits(1)]],
  exports: [exp("f", 0, 0)],
  elems: [[0x00, ...ic(0), 0x0b, ...vec([[0]])]],
  code: [body([], [0xd2, 0, 0xd2, 0, ...ic(1), 0x1b])],
}));

// Valid-but-tricky: unreachable polymorphism, dead code
T("unreachable-polymorphic", () => WA.validate(mod({
  types: [funcType([], [I32])], funcs: [[0]],
  exports: [exp("f", 0, 0)],
  code: [body([], [0x00, 0x6a])],
})));
T("dead-code-after-br", () => {
  const i = instantiate(mod({
    types: [funcType([], [I32])], funcs: [[0]],
    exports: [exp("f", 0, 0)],
    code: [body([], [
      0x02, I32, ...ic(42), 0x0c, 0, 0x00, 0x0b])],
  }));
  return i.exports.f();
});
T("empty-module", () => WA.validate(mod({})) + "/" +
  (new WA.Instance(new WA.Module(mod({}))) instanceof WA.Instance));

// Link errors
T("link-table-elem-mismatch", () => instantiate(mod({
  imports: [imp("e", "t", [0x01, FUNCREF, ...limits(1)])],
}), { e: { t: new WA.Table({ initial: 1, element: "externref" }) } }));
T("link-global-mutability", () => instantiate(mod({
  imports: [imp("e", "g", [0x03, I32, 0x00])],
}), { e: { g: new WA.Global({ value: "i32", mutable: true }, 1) } }));
T("link-memory-max", () => instantiate(mod({
  imports: [imp("e", "m", [0x02, ...limits(1, 2)])],
}), { e: { m: new WA.Memory({ initial: 1, maximum: 4 }) } }));
console.log("done");
