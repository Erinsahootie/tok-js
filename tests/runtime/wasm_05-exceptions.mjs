// RT3: exception handling (try_table/throw/throw_ref,
// Tag/Exception/JSTag) + tail calls. Catch label depths
// count enclosing blocks only (try_table is not a target).
import { WA, T, mod, funcType, exp, imp, body, ic, vec,
         I32, EXTERNREF, instantiate } from "./_wasm_helper.mjs";

// (module (tag $e (param i32))
//   (func (export "throwIt") (param i32) local.get 0 throw $e)
//   (func (export "catchIt") (param i32) (result i32)
//     block (result i32)
//       try_table (catch $e 0)
//         local.get 0 call $throwIt
//       end
//       i32.const -1
//     end)
//   (func (export "catchAll") (result i32)
//     block
//       try_table (catch_all 0) i32.const 5 throw $e end
//       i32.const -2 return
//     end
//     i32.const 55)
//   (func (export "trapNotCaught") (result i32)
//     block
//       try_table (catch_all 0) unreachable end
//       i32.const -3 return
//     end
//     i32.const 66))
const inst = instantiate(mod({
  types: [funcType([I32], []), funcType([I32], [I32]),
          funcType([], [I32])],
  funcs: [[0], [1], [2], [2]],
  tags: [[0x00, 0]],
  exports: [exp("tag", 4, 0), exp("throwIt", 0, 0),
            exp("catchIt", 0, 1), exp("catchAll", 0, 2),
            exp("trapNotCaught", 0, 3)],
  code: [
    body([], [0x20, 0, 0x08, 0]),
    body([], [
      0x02, I32,
        0x1f, 0x40, ...vec([[0x00, 0x00, 0x00]]),
          0x20, 0, 0x10, 0,
        0x0b,
        ...ic(-1),
      0x0b]),
    body([], [
      0x02, 0x40,
        0x1f, 0x40, ...vec([[0x02, 0x00]]),
          ...ic(5), 0x08, 0,
        0x0b,
        ...ic(-2), 0x0f,
      0x0b,
      ...ic(55)]),
    body([], [
      0x02, 0x40,
        0x1f, 0x40, ...vec([[0x02, 0x00]]),
          0x00,
        0x0b,
        ...ic(-3), 0x0f,
      0x0b,
      ...ic(66)]),
  ],
}));
T("catchIt", () => inst.exports.catchIt(42));
T("catchAll", () => inst.exports.catchAll());
T("throwIt-js", () => {
  try { inst.exports.throwIt(9); return "no-throw"; }
  catch (e) {
    return (e instanceof WA.Exception) + "/" +
      e.is(inst.exports.tag) + "/" + e.getArg(inst.exports.tag, 0);
  }
});
T("trap-not-caught", () => inst.exports.trapNotCaught());
T("tag-export", () => inst.exports.tag instanceof WA.Tag);

// catch_ref + throw_ref. Block type () -> (i32 exnref);
// exnref valtype = (ref null exn) = 0x63 0x69.
const EXNREF = [0x63, 0x69];
const rethrowInst = instantiate(mod({
  types: [
    funcType([I32], []),                // 0 tag type
    funcType([], [I32]),                // 1
    [0x60, 0x00, 0x02, I32, ...EXNREF], // 2
  ],
  funcs: [[1], [1]],
  tags: [[0x00, 0]],
  exports: [exp("tag", 4, 0), exp("rethrow", 0, 0),
            exp("catchAndRead", 0, 1)],
  code: [
    // (local exnref)
    // block (type 2)
    //   try_table (type 2) (catch_ref 0 0)
    //     i32.const 7 throw 0
    //   end
    // end
    // local.set 0 (exnref) drop (i32) local.get 0 throw_ref
    // i32.const -1
    body([[1, ...EXNREF]], [
      0x02, 0x02,
        0x1f, 0x02, ...vec([[0x01, 0x00, 0x00]]),
          ...ic(7), 0x08, 0,
        0x0b,
      0x0b,
      0x21, 0, 0x1a, 0x20, 0, 0x0a, ...ic(-1)]),
    body([[1, ...EXNREF]], [
      0x02, 0x02,
        0x1f, 0x02, ...vec([[0x01, 0x00, 0x00]]),
          ...ic(7), 0x08, 0,
        0x0b,
      0x0b,
      0x21, 0]),
  ],
}));
T("catchRef-read", () => rethrowInst.exports.catchAndRead());
T("rethrow-js", () => {
  try { rethrowInst.exports.rethrow(); return "no-throw"; }
  catch (e) {
    return (e instanceof WA.Exception) + "/" +
      e.getArg(rethrowInst.exports.tag, 0);
  }
});

// JSTag: JS import throws; wasm catches via imported JSTag.
// Func indices: boom=0 (import), run=1, runAll=2.
const marker = { id: 1234 };
const jsTagInst = instantiate(mod({
  types: [funcType([EXTERNREF], []), funcType([], []),
          funcType([], [I32]), funcType([], [EXTERNREF])],
  imports: [imp("e", "tag", [0x04, 0x00, 0]),
            imp("e", "boom", [0x00, 1])],
  funcs: [[2], [2], [3]],
  exports: [exp("run", 0, 1), exp("runAll", 0, 2),
            exp("payload", 0, 3)],
  code: [
    // block (result externref)
    //   try_table (catch 0 0) call 0 end
    //   ref.null extern
    // end ref.is_null
    body([], [
      0x02, EXTERNREF,
        0x1f, 0x40, ...vec([[0x00, 0x00, 0x00]]),
          0x10, 0,
        0x0b,
        0xd0, EXTERNREF,
      0x0b,
      0xd1]),
    body([], [
      0x02, 0x40,
        0x1f, 0x40, ...vec([[0x02, 0x00]]),
          0x10, 0,
        0x0b,
        ...ic(-9), 0x0f,
      0x0b,
      ...ic(88)]),
    body([], [
      0x02, EXTERNREF,
        0x1f, 0x40, ...vec([[0x00, 0x00, 0x00]]),
          0x10, 0,
        0x0b,
        0xd0, EXTERNREF,
      0x0b]),
  ],
}), { e: { tag: WA.JSTag, boom: () => { throw marker; } } });
T("jstag-catch-isnull", () => jsTagInst.exports.run());
T("jstag-catch-all", () => jsTagInst.exports.runAll());
T("jstag-payload", () => jsTagInst.exports.payload() === marker);

// Uncaught JS exception propagates unchanged (boom=0, run=1)
const uncaught = instantiate(mod({
  types: [funcType([], []), funcType([], [I32])],
  imports: [imp("e", "boom", [0x00, 0])],
  funcs: [[1]],
  exports: [exp("run", 0, 1)],
  code: [body([], [0x10, 0, ...ic(1)])],
}), { e: { boom: () => { throw marker; } } });
T("js-uncaught", () => {
  try { uncaught.exports.run(); return "no-throw"; }
  catch (e) { return e === marker; }
});

// Tail calls: return_call + return_call_indirect.
const tail = instantiate(mod({
  types: [funcType([I32], [I32]), funcType([I32, I32], [I32])],
  funcs: [[1], [0], [0]],
  tables: [[0x70, 0x00, 1]],
  exports: [exp("count", 0, 0), exp("even", 0, 1),
            exp("odd", 0, 2)],
  elems: [[0x00, ...ic(0), 0x0b, ...vec([[1]])]],
  code: [
    body([], [
      0x20, 1, 0x45, 0x04, I32, 0x20, 0, 0x05,
        0x20, 0, ...ic(1), 0x6a,
        0x20, 1, ...ic(1), 0x6b,
        0x12, 0,
      0x0b]),
    body([], [
      0x20, 0, 0x45, 0x04, I32, ...ic(1), 0x05,
        0x20, 0, ...ic(1), 0x6b, 0x12, 2,
      0x0b]),
    body([], [
      0x20, 0, 0x45, 0x04, I32, ...ic(0), 0x05,
        0x20, 0, ...ic(1), 0x6b, ...ic(0), 0x13, 0, 0,
      0x0b]),
  ],
}));
T("return_call", () => tail.exports.count(0, 100000));
T("return_call_mutual", () => tail.exports.even(100001) + "/" +
  tail.exports.odd(100001));
console.log("done");
