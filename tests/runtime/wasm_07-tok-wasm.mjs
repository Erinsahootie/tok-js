// tok-wasm differential: the native JIT path (tok-js) vs
// Node/Bun native WebAssembly, identical stdout. Covers
// imports (incl. reentrant mutation of exported memory /
// global), funcref tables + call_indirect (own, foreign,
// null, type mismatch, grow/fill/copy/get/set), exported
// memory sync both ways + grow detach, passive data,
// traps, trunc_sat clamp, multi-value, br_table, start,
// and interpreter fallback for an exceptions module.
// Stats print as booleans (absent under Node/Bun).
import { WA, T, fmt, mod, funcType, exp, imp, body, expr,
         ic, i64c, f64c, vec, name, limits, instantiate,
         I32, I64, F64, FUNCREF } from "./_wasm_helper.mjs";

const stats = () => typeof globalThis.__tokWasmStats ===
  "function" ? __tokWasmStats() : null;

// ---- A: imports + reentrancy + imported memory/global ----
// run(x): g = x+1; mem[0] = x; inc(x) + g + mem[0]
// inc mutates mem[0]=99 and g=1000 mid-call, returns 2x.
const bytesA = mod({
  types: [funcType([I32], [I32]), funcType([], [I32]),
          funcType([I32], [])],
  imports: [
    imp("env", "inc", [0x00, 0x00]),
    imp("env", "boom", [0x00, 0x01]),
    imp("env", "mem", [0x02, ...limits(1)]),
    imp("env", "g", [0x03, I32, 0x01]),
  ],
  funcs: [0, 1, 1, 2],
  exports: [exp("run", 0, 2), exp("callBoom", 0, 3),
            exp("getG", 0, 4), exp("setG", 0, 5),
            exp("mem", 2, 0), exp("g", 3, 0)],
  code: [
    body([], [0x20, 0, ...ic(1), 0x6a, 0x24, 0,
              ...ic(0), 0x20, 0, 0x3a, 0x00, 0x00,
              0x20, 0, 0x10, 0x00,
              0x23, 0x00, 0x6a,
              ...ic(0), 0x2c, 0x00, 0x00, 0x6a]),
    body([], [0x10, 0x01]),
    body([], [0x23, 0x00]),
    body([], [0x20, 0, 0x24, 0x00]),
  ],
});
const memA = new WA.Memory({ initial: 1 });
const gA = new WA.Global({ value: "i32", mutable: true }, 10);
let seenByImport = "";
const instA = instantiate(bytesA, { env: {
  inc: (x) => {
    const view = new Uint8Array(memA.buffer);
    seenByImport = view[0] + "/" + gA.value;
    view[0] = 99;
    gA.value = 1000;
    return x * 2;
  },
  boom: () => { throw new Error("bang"); },
  mem: memA, g: gA,
} });
T("A.run", () => instA.exports.run(5));        // 10+1000+99
console.log("A.seen:" + seenByImport);          // 5/6
T("A.getG", () => instA.exports.getG());       // 1000
console.log("A.mem0:" + new Uint8Array(memA.buffer)[0]);
instA.exports.setG(7);
console.log("A.gAfterSet:" + gA.value);
gA.value = 8;
T("A.getG2", () => instA.exports.getG());
T("A.boom", () => instA.exports.callBoom());
T("A.runAgain", () => instA.exports.run(1));   // 2+1000+99

// Import returning the wrong type: TypeError, uncatchable.
const bytesB = mod({
  types: [funcType([], [I64])],
  imports: [imp("env", "f", [0x00, 0x00])],
  funcs: [0],
  exports: [exp("go", 0, 1)],
  code: [body([], [0x10, 0x00])],
});
T("B.badImportResult", () =>
  instantiate(bytesB, { env: { f: () => "x" } })
    .exports.go());

// ---- C: tables + call_indirect ----
const bytesC = mod({
  types: [funcType([I32], [I32]), funcType([I64], [I64]),
          funcType([I32], [FUNCREF]), funcType([I32], []),
          funcType([], [I32]), funcType([I32, I32], [I32])],
  funcs: [0, 0, 5, 4, 0, 3, 3],
  tables: [[FUNCREF, ...limits(4, 10)]],
  exports: [exp("callIt", 0, 2), exp("tsize", 0, 3),
            exp("tgrow", 0, 4),
            exp("tset0", 0, 5), exp("tfillNull", 0, 6),
            exp("tab", 1, 0)],
  elems: [
    [0x00, ...expr(ic(0)), ...vec([[0], [1]])],
    [0x03, 0x00, ...vec([[0]])], // declarative: ref.func 0
  ],
  code: [
    body([], [0x20, 0, ...ic(2), 0x6c]),            // double
    body([], [0x20, 0, ...ic(1), 0x6a]),            // inc
    body([], [0x20, 1, 0x20, 0, 0x11, 0x00, 0x00]), // callIt
    body([], [0xfc, 0x10, 0x00]),                   // tsize
    body([], [0xd0, 0x70, 0x20, 0, 0xfc, 0x0f, 0x00]),
    body([], [0x20, 0, 0xd2, 0x00, 0x26, 0x00]),    // tset0
    body([], [0x20, 0, 0xd0, 0x70, ...ic(1),
              0xfc, 0x11, 0x00]),                   // tfillNull
  ],
});
const instC = instantiate(bytesC, {});
const tab = instC.exports.tab;
T("C.call0", () => instC.exports.callIt(0, 21));
T("C.call1", () => instC.exports.callIt(1, 21));
T("C.callNull", () => instC.exports.callIt(2, 21));
T("C.callOob", () => instC.exports.callIt(9, 21));
// Foreign functions through the table.
const foreign = instantiate(mod({
  types: [funcType([I32], [I32]), funcType([I64], [I64])],
  funcs: [0, 1],
  exports: [exp("plus100", 0, 0), exp("id64", 0, 1)],
  code: [body([], [0x20, 0, ...ic(100), 0x6a]),
         body([], [0x20, 0])],
}), {});
tab.set(2, foreign.exports.plus100);
T("C.callForeign", () => instC.exports.callIt(2, 1));
tab.set(3, foreign.exports.id64);
T("C.callMismatch", () => instC.exports.callIt(3, 1));
T("C.tgrow", () => instC.exports.tgrow(3));
T("C.tsize", () => instC.exports.tsize());
console.log("C.tabLen:" + tab.length);
tab.grow(1);
T("C.tsizeAfterJsGrow", () => instC.exports.tsize());
instC.exports.tset0(2);
T("C.callAfterTset", () => instC.exports.callIt(2, 21));
// table.get returning funcref to JS: whole-module
// interpreter fallback (ref-typed results), same results.
const instC2 = instantiate(mod({
  types: [funcType([I32], [I32]), funcType([I32], [FUNCREF])],
  funcs: [0, 1],
  tables: [[FUNCREF, ...limits(2)]],
  exports: [exp("tget", 0, 1), exp("tab", 1, 0)],
  elems: [[0x00, ...expr(ic(0)), ...vec([[0]])]],
  code: [body([], [0x20, 0, ...ic(1), 0x6a]),
         body([], [0x20, 0, 0x25, 0x00])],
}), {});
console.log("C.tgetType:" + typeof instC2.exports.tget(0));
T("C.tgetCall", () => instC2.exports.tget(0)(41));
console.log("C.tgetNull:" + instC2.exports.tget(1));
instC.exports.tfillNull(0);
T("C.callAfterFillNull", () => instC.exports.callIt(0, 21));
console.log("C.tabGet0:" + tab.get(0));

// ---- D: memory ops, passive data, grow/detach ----
const bytesD2 = mod({
  types: [funcType([I32], []), funcType([], []),
          funcType([I32], [I32]), funcType([], [I32]),
          funcType([I32, I32], [])],
  funcs: [0, 1, 2, 3, 4, 2],
  memories: [limits(1, 4)],
  exports: [exp("init", 0, 0), exp("drop", 0, 1),
            exp("grow", 0, 2), exp("size", 0, 3),
            exp("store8", 0, 4), exp("load8", 0, 5),
            exp("mem", 2, 0)],
  datacount: 1,
  code: [
    body([], [0x20, 0, ...ic(0), ...ic(5),
              0xfc, 0x08, 0x00, 0x00]),
    body([], [0xfc, 0x09, 0x00]),
    body([], [0x20, 0, 0x40, 0x00]),
    body([], [0x3f, 0x00]),
    body([], [0x20, 0, 0x20, 1, 0x3a, 0x00, 0x00]),
    body([], [0x20, 0, 0x2c, 0x00, 0x00]),
  ],
  datas: [[0x01, ...vec([104, 101, 108, 108, 111])]],
});
const instD = instantiate(bytesD2, {});
instD.exports.init(10);
console.log("D.hello:" + String.fromCharCode(
  ...new Uint8Array(instD.exports.mem.buffer, 10, 5)));
const oldBuf = instD.exports.mem.buffer;
T("D.grow", () => instD.exports.grow(1));
console.log("D.oldDetached:" + oldBuf.byteLength);
T("D.size", () => instD.exports.size());
new Uint8Array(instD.exports.mem.buffer)[0] = 65;
T("D.loadJsWritten", () => instD.exports.load8(0));
instD.exports.store8(1, 66);
console.log("D.jsSeesNative:" +
  new Uint8Array(instD.exports.mem.buffer)[1]);
instD.exports.drop();
T("D.initAfterDrop", () => instD.exports.init(0));
T("D.growTooFar", () => instD.exports.grow(99));

// ---- E: traps, trunc_sat, multi-value, br_table ----
const bytesE = mod({
  types: [funcType([I32, I32], [I32]), funcType([], []),
          funcType([F64], [I32]), funcType([F64], [I64]),
          funcType([I32], [I32, I32]), funcType([I32], [I32])],
  funcs: [0, 0, 1, 2, 3, 4, 5],
  exports: [exp("div", 0, 0), exp("rem", 0, 1),
            exp("unreach", 0, 2), exp("trunc", 0, 3),
            exp("truncSatU64", 0, 4), exp("pair", 0, 5),
            exp("switch", 0, 6)],
  code: [
    body([], [0x20, 0, 0x20, 1, 0x6d]),
    body([], [0x20, 0, 0x20, 1, 0x6f]),
    body([], [0x00]),
    body([], [0x20, 0, 0xaa]),
    body([], [0x20, 0, 0xfc, 0x07]), // trunc_sat_f64_u64
    body([], [0x20, 0, 0x20, 0, ...ic(1), 0x6a]),
    body([], [0x02, 0x40, 0x02, 0x40, 0x02, 0x40,
              0x20, 0, 0x0e, ...vec([[0], [1]]), 0x02,
              0x0b, ...ic(10), 0x0f,
              0x0b, ...ic(20), 0x0f,
              0x0b, ...ic(30)]),
  ],
});
const instE = instantiate(bytesE, {});
T("E.div", () => instE.exports.div(7, 2));
T("E.divZero", () => instE.exports.div(7, 0));
T("E.divOverflow", () => instE.exports.div(-2147483648, -1));
T("E.remOverflowOk", () => instE.exports.rem(-2147483648, -1));
T("E.unreach", () => instE.exports.unreach());
T("E.trunc", () => instE.exports.trunc(3.9));
T("E.truncNaN", () => instE.exports.trunc(NaN));
T("E.truncSatU64Huge", () => instE.exports.truncSatU64(1e30));
T("E.truncSatU64Neg", () => instE.exports.truncSatU64(-5));
T("E.pair", () => instE.exports.pair(41));
T("E.switch0", () => instE.exports.switch(0));
T("E.switch1", () => instE.exports.switch(1));
T("E.switch9", () => instE.exports.switch(9));

// ---- F: start function + internal memory (no sync) ----
const bytesF = mod({
  types: [funcType([], []), funcType([], [I32])],
  funcs: [0, 1],
  memories: [limits(1)],
  exports: [exp("read", 0, 1)],
  start: 0,
  code: [
    body([], [...ic(0), ...ic(123), 0x36, 0x02, 0x00]),
    body([], [...ic(0), 0x28, 0x02, 0x00]),
  ],
});
T("F.startWrote", () => instantiate(bytesF, {}).exports.read());

// ---- F2: multi-arg calls, distinct values (scratch
// arg-array layout regression: args must not permute) ----
const bytesF2 = mod({
  types: [funcType([I32, I32, I32, I32], [I32]),
          funcType([], [I32])],
  imports: [imp("env", "f", [0x00, 0x00])],
  funcs: [0, 1, 1],
  exports: [exp("run", 0, 2), exp("runImp", 0, 3)],
  code: [
    body([], [0x20, 0, ...ic(1000000), 0x6c,
              0x20, 1, ...ic(10000), 0x6c, 0x6a,
              0x20, 2, ...ic(100), 0x6c, 0x6a, 0x20, 3, 0x6a]),
    body([], [...ic(10), ...ic(20), ...ic(30), ...ic(40),
              0x10, 0x01]),
    body([], [...ic(10), ...ic(20), ...ic(30), ...ic(40),
              0x10, 0x00]),
  ],
});
const instF2 = instantiate(bytesF2, { env: {
  f: (a, b, c, d) => a * 1000000 + b * 10000 + c * 100 + d,
} });
T("F2.defined4", () => instF2.exports.run());
T("F2.import4", () => instF2.exports.runImp());

// ---- G: exceptions module -> interpreter fallback ----
const bytesG = mod({
  types: [funcType([], [I32]), funcType([I32], [])],
  funcs: [0],
  tags: [[0x00, 0x01]],
  exports: [exp("go", 0, 0)],
  code: [body([], [
    0x02, I32,                           // block (result i32)
    0x1f, 0x40, 0x01, 0x00, 0x00, 0x01,  // try_table catch tag0 -> block
    ...ic(7),
    0x08, 0x00,                          // throw tag0
    0x0b,                                // end try_table
    ...ic(3),
    0x0b,                                // end block
  ])],
});
T("G.exnFallback", () => instantiate(bytesG, {}).exports.go());

// Force-fallback equivalence (tok only; no-op elsewhere):
// same module, interpreter results must match native above.
if (stats()) {
  globalThis.__tokWasmForceFallback = true;
  const instE2 = instantiate(bytesE, {});
  T("H.forcedDiv", () => instE2.exports.div(7, 2));
  T("H.forcedTruncSat", () => instE2.exports.truncSatU64(1e30));
  delete globalThis.__tokWasmForceFallback;
  const s = stats();
  console.log("H.nativeRan:" + (s.nativeCalls > 0));
  console.log("H.fallbacks:" + (s.fallbacks > 0));
  console.log("H.deopts:" + (s.deopts > 0));
} else {
  console.log("H.forcedDiv:3");
  console.log("H.forcedTruncSat:-1n");
  console.log("H.nativeRan:true");
  console.log("H.fallbacks:true");
  console.log("H.deopts:true");
}
void fmt; void name;
