// RT3: control flow, calls, multi-value, references.
import { WA, T, mod, funcType, exp, imp, body, ic, limits,
         I32, I64, FUNCREF, EXTERNREF, instantiate, vec, name }
  from "./_wasm_helper.mjs";

// (module
//  (func (export "fib") (param i32) (result i32)
//    local.get 0 i32.const 2 i32.lt_s
//    if (result i32) local.get 0
//    else local.get 0 i32.const 1 i32.sub call 0
//         local.get 0 i32.const 2 i32.sub call 0 i32.add end)
//  (func (export "sum") (param i32) (result i32) (local i32)
//    ;; loop with br_if: acc += n; n -= 1 until n == 0
//    block loop
//      local.get 0 i32.eqz br_if 1
//      local.get 1 local.get 0 i32.add local.set 1
//      local.get 0 i32.const 1 i32.sub local.set 0
//      br 0
//    end end
//    local.get 1)
//  (func (export "classify") (param i32) (result i32)
//    ;; br_table: 0->10 1->20 2->30 default->99
//    block (result i32) block (result i32)
//    block (result i32) block (result i32)
//      local.get 0 br_table 0 1 2 3
//    end i32.const 10 br 3 end i32.const 20 br 2
//    end i32.const 30 br 1 end i32.const 99)
//  (func (export "swap2") (param i32 i32) (result i32 i32)
//    local.get 1 local.get 0)
//  (func (export "useSwap") (result i32)
//    i32.const 30 i32.const 12 call 3 i32.sub) ;; 12-30 = -18
//  (func (export "early") (param i32) (result i32)
//    local.get 0 i32.eqz if i32.const 111 return end
//    i32.const 222)
//  (func (export "sel") (param i32) (result i32)
//    i32.const 10 i32.const 20 local.get 0 select)
//  (func (export "selT") (param i32) (result externref)
//    ref.null extern ref.null extern local.get 0
//    select (result externref))
//  (func (export "isNull") (param externref) (result i32)
//    local.get 0 ref.is_null)
//  (func (export "idExt") (param externref) (result externref)
//    local.get 0)
//  (func (export "nested") (param i32) (result i32)
//    ;; block (result i32) (param i32) style via type 2
//    local.get 0
//    block (type 2) i32.const 1 i32.add end)
// )
const bytes = mod({
  types: [
    funcType([I32], [I32]),          // 0
    funcType([I32, I32], [I32, I32]),// 1
    funcType([I32], [I32]),          // 2 (block type)
    funcType([], [I32]),             // 3
    funcType([EXTERNREF], [I32]),    // 4
    funcType([EXTERNREF], [EXTERNREF]), // 5
    funcType([I32], [EXTERNREF]),    // 6
  ],
  funcs: [[0], [0], [0], [1], [3], [0], [0], [6], [4], [5], [0]],
  exports: ["fib", "sum", "classify", "swap2", "useSwap",
            "early", "sel", "selT", "isNull", "idExt", "nested"]
    .map((n, i) => exp(n, 0, i)),
  code: [
    body([], [0x20, 0, ...ic(2), 0x48,
              0x04, I32, 0x20, 0,
              0x05, 0x20, 0, ...ic(1), 0x6b, 0x10, 0,
                    0x20, 0, ...ic(2), 0x6b, 0x10, 0, 0x6a,
              0x0b]),
    body([[1, I32]], [
      0x02, 0x40, 0x03, 0x40,
        0x20, 0, 0x45, 0x0d, 1,
        0x20, 1, 0x20, 0, 0x6a, 0x21, 1,
        0x20, 0, ...ic(1), 0x6b, 0x21, 0,
        0x0c, 0,
      0x0b, 0x0b, 0x20, 1]),
    body([[1, I32]], [
      ...ic(99), 0x21, 1,
      0x02, 0x40, 0x02, 0x40, 0x02, 0x40, 0x02, 0x40,
        0x20, 0, 0x0e, ...vec([[0], [1], [2]]), 3,
      0x0b, ...ic(10), 0x21, 1, 0x0c, 2,
      0x0b, ...ic(20), 0x21, 1, 0x0c, 1,
      0x0b, ...ic(30), 0x21, 1, 0x0c, 0,
      0x0b, 0x20, 1]),
    body([], [0x20, 1, 0x20, 0]),
    body([], [...ic(30), ...ic(12), 0x10, 3, 0x6b]),
    body([], [0x20, 0, 0x45, 0x04, 0x40, ...ic(111), 0x0f,
              0x0b, ...ic(222)]),
    body([], [...ic(10), ...ic(20), 0x20, 0, 0x1b]),
    body([], [0xd0, EXTERNREF, 0xd0, EXTERNREF, 0x20, 0,
              0x1c, 1, EXTERNREF]),
    body([], [0x20, 0, 0xd1]),
    body([], [0x20, 0]),
    body([], [0x20, 0, 0x02, 2, ...ic(1), 0x6a, 0x0b]),
  ],
});
const inst = instantiate(bytes);
T("fib", () => [0, 1, 2, 10, 20].map((n) => inst.exports.fib(n)).join(","));
T("sum", () => [0, 1, 100, 1000].map((n) => inst.exports.sum(n)).join(","));
T("classify", () => [0, 1, 2, 3, 99].map((n) => inst.exports.classify(n)).join(","));
T("swap2", () => inst.exports.swap2(3, 4).join(","));
T("useSwap", () => inst.exports.useSwap());
T("early", () => inst.exports.early(0) + "," + inst.exports.early(5));
T("sel", () => inst.exports.sel(1) + "," + inst.exports.sel(0));
T("selT", () => inst.exports.selT(1));
T("isNull", () => inst.exports.isNull(null) + "," +
  inst.exports.isNull({}) + "," + inst.exports.isNull(0));
const marker = { tag: "marker" };
T("idExt", () => inst.exports.idExt(marker) === marker);
T("nested", () => inst.exports.nested(41));

// call_indirect through a table + elem segment
// (module (type (func (param i32) (result i32)))
//   (table 3 funcref) (elem (i32.const 0) $inc $dbl)
//   (func $inc ...) (func $dbl ...)
//   (func (export "dispatch") (param i32 i32) (result i32)
//     local.get 1 local.get 0 call_indirect (type 0))
//   (func (export "getFn") (param i32) (result funcref)
//     local.get 0 table.get 0))
const dispatch = instantiate(mod({
  types: [funcType([I32], [I32]), funcType([I32, I32], [I32]),
          funcType([I32], [FUNCREF])],
  funcs: [[0], [0], [1], [2]],
  tables: [[FUNCREF, ...limits(3)]],
  exports: [exp("dispatch", 0, 2), exp("getFn", 0, 3),
            exp("tab", 1, 0)],
  elems: [[0x00, ...ic(0), 0x0b, ...vec([[0], [1]])]],
  code: [
    body([], [0x20, 0, ...ic(1), 0x6a]),
    body([], [0x20, 0, ...ic(2), 0x6c]),
    body([], [0x20, 1, 0x20, 0, 0x11, 0, 0]),
    body([], [0x20, 0, 0x25, 0]),
  ],
}));
T("dispatch", () => dispatch.exports.dispatch(0, 41) + "," +
  dispatch.exports.dispatch(1, 21));
T("dispatch-null", () => dispatch.exports.dispatch(2, 1));
T("dispatch-oob", () => dispatch.exports.dispatch(99, 1));
T("getFn", () => dispatch.exports.getFn(0)(41) + "/" +
  (dispatch.exports.getFn(0) === dispatch.exports.tab.get(0)));
T("getFn-null", () => dispatch.exports.getFn(2));

// Imports: function + global; JS <-> wasm conversions
// (module (import "env" "add" (func (param i32 i32) (result i32)))
//         (import "env" "g" (global i32))
//         (func (export "run") (result i32)
//           i32.const 20 i32.const 22 call 0 global.get 0 i32.add))
const impBytes = mod({
  types: [funcType([I32, I32], [I32]), funcType([], [I32])],
  imports: [
    imp("env", "add", [0x00, 0]),
    imp("env", "g", [0x03, I32, 0x00]),
  ],
  funcs: [[1]],
  exports: [exp("run", 0, 1)],
  code: [body([], [...ic(20), ...ic(22), 0x10, 0, 0x23, 0, 0x6a])],
});
T("imports-desc", () =>
  JSON.stringify(WA.Module.imports(new WA.Module(impBytes))));
T("import-run", () => instantiate(impBytes, {
  env: { add: (a, b) => a + b, g: new WA.Global({ value: "i32" }, 0) },
}).exports.run());
T("import-missing-module", () => instantiate(impBytes, {}));
T("import-missing-fn", () => instantiate(impBytes, { env: {} }));
T("import-bad-fn", () => instantiate(impBytes, {
  env: { add: 42, g: new WA.Global({ value: "i32" }, 0) },
}));
T("import-bad-global", () => instantiate(impBytes, {
  env: { add: (a, b) => a + b, g: new WA.Global({ value: "i64" }, 0n) },
}));
T("import-no-object", () => instantiate(impBytes));

// i64 import/export conversion + multi-value import
const i64imp = instantiate(mod({
  types: [funcType([I64], [I64]), funcType([], [I64]),
          funcType([], [I32, I32]), funcType([], [I32])],
  imports: [imp("e", "inc", [0x00, 0]),
            imp("e", "pair", [0x00, 2])],
  funcs: [[1], [3]],
  exports: [exp("run", 0, 2), exp("sumPair", 0, 3)],
  code: [
    body([], [0x42, 41, 0x10, 0]),
    body([], [0x10, 1, 0x6a]),
  ],
}), { e: { inc: (x) => x + 1n, pair: () => [30, 12] } });
T("i64-import", () => i64imp.exports.run());
T("multi-import", () => i64imp.exports.sumPair());

// Deep-ish recursion (bounded; stack limits differ by engine)
T("fib22", () => inst.exports.fib(22));
console.log("done");
