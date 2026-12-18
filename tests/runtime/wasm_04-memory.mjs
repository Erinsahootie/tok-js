// RT3: memory load/store, segments, bulk ops, globals,
// start function, custom sections, multi-memory.
import { WA, T, mod, funcType, exp, imp, body, ic, i64c, limits,
         name, section, vec, I32, I64, F64, FUNCREF, instantiate }
  from "./_wasm_helper.mjs";

// (module (memory (export "mem") 1 2)
//   (data (i32.const 16) "hello")
//   (global $g (mut i32) (i32.const 7))
//   (func (export "load8") (param i32) (result i32)
//     local.get 0 i32.load8_u)
//   ... store/load widths, size/grow, fill/copy/init ...)
const load = (op) => body([], [0x20, 0, op, 0x00, 0x00]);
const bytes = mod({
  types: [funcType([I32], [I32]), funcType([I32, I32], []),
          funcType([], [I32]), funcType([I32], [I64]),
          funcType([I32, I64], []), funcType([I32], [F64]),
          funcType([I32, F64], [])],
  funcs: [[0], [0], [0], [0], [1], [1], [2], [0], [3], [4],
          [5], [6], [0], [0], [0]],
  memories: [limits(1, 2)],
  globals: [[I32, 0x01, ...ic(7), 0x0b]],
  exports: [
    exp("mem", 2, 0), exp("g", 3, 0),
    exp("load8u", 0, 0), exp("load8s", 0, 1),
    exp("load16u", 0, 2), exp("load32", 0, 3),
    exp("store8", 0, 4), exp("store32", 0, 5),
    exp("size", 0, 6), exp("grow", 0, 7),
    exp("load64", 0, 8), exp("store64", 0, 9),
    exp("loadF64", 0, 10), exp("storeF64", 0, 11),
    exp("getG", 0, 12), exp("setG", 0, 13),
    exp("loadOff", 0, 14),
  ],
  datacount: 2,
  code: [
    load(0x2d), load(0x2c), load(0x2f), load(0x28),
    body([], [0x20, 0, 0x20, 1, 0x3a, 0x00, 0x00]), // i32.store8
    body([], [0x20, 0, 0x20, 1, 0x36, 0x02, 0x00]), // i32.store
    body([], [0x3f, 0x00]),                          // memory.size
    body([], [0x20, 0, 0x40, 0x00]),                 // memory.grow
    load(0x29),                                      // i64.load
    body([], [0x20, 0, 0x20, 1, 0x37, 0x03, 0x00]), // i64.store
    load(0x2b),                                      // f64.load
    body([], [0x20, 0, 0x20, 1, 0x39, 0x03, 0x00]), // f64.store
    body([], [0x23, 0]),
    body([], [0x20, 0, 0x24, 0, ...ic(0)]), // setG returns 0? no: type (i32)->i32
    body([], [0x20, 0, 0x28, 0x02, 0x10]),  // i32.load offset=16
  ],
  datas: [
    [0x00, ...ic(16), 0x0b, ...vec([104, 101, 108, 108, 111])],
    [0x01, ...vec([65, 66, 67])], // passive "ABC"
  ],
  custom: [section(0, [...name("mysection"), 1, 2, 3])],
});
const inst = instantiate(bytes);
const u8 = () => new Uint8Array(inst.exports.mem.buffer);
T("data-seg", () => String.fromCharCode(...u8().slice(16, 21)));
T("load8u", () => inst.exports.load8u(16));
T("load32", () => inst.exports.load32(16).toString(16));
T("loadOff", () => inst.exports.loadOff(0).toString(16));
inst.exports.store8(100, 0xff);
T("store8-sign", () => inst.exports.load8u(100) + "/" +
  inst.exports.load8s(100));
inst.exports.store32(104, 0xdeadbeef | 0);
T("store32", () => (inst.exports.load32(104) >>> 0).toString(16) +
  "/" + inst.exports.load16u(104).toString(16));
inst.exports.store64(112, -2n);
T("store64", () => inst.exports.load64(112));
inst.exports.storeF64(120, 1.5);
T("storeF64", () => inst.exports.loadF64(120));
T("size", () => inst.exports.size());
T("oob-load", () => inst.exports.load8u(65536));
T("oob-store", () => inst.exports.store32(65534, 1));
T("oob-negative-addr", () => inst.exports.load8u(-1));
const oldBuf = inst.exports.mem.buffer;
T("grow", () => inst.exports.grow(1) + "/" + inst.exports.size() +
  "/" + inst.exports.mem.buffer.byteLength + "/" + oldBuf.byteLength);
T("grow-past-max", () => inst.exports.grow(1));
T("global", () => inst.exports.g.value + "/" + inst.exports.getG());
inst.exports.g.value = 99;
T("global-js-set", () => inst.exports.getG());
inst.exports.setG(123);
T("global-wasm-set", () => inst.exports.g.value);
T("custom-section", () => {
  const secs = WA.Module.customSections(new WA.Module(bytes), "mysection");
  return secs.length + "/" + [...new Uint8Array(secs[0])].join(",");
});

// Bulk memory + table ops
// (module (memory 1) (table 4 funcref)
//   (data (passive) "XYZ") (elem (passive func) $f)
//   (func $f (result i32) i32.const 77)
//   (func (export "init") memory.init 0 ... ) ...)
const bulk = instantiate(mod({
  types: [funcType([], [I32]), funcType([], [])],
  funcs: [[0], [1], [1], [1], [0], [0]],
  tables: [[FUNCREF, ...limits(4)]],
  memories: [limits(1)],
  exports: [exp("mem", 2, 0), exp("tab", 1, 0),
            exp("run", 0, 1), exp("drop", 0, 2),
            exp("fillCopy", 0, 3), exp("tabSize", 0, 4),
            exp("tabGrow", 0, 5)],
  elems: [[0x01, 0x00, ...vec([[0]])]],
  datacount: 1,
  code: [
    body([], ic(77)),
    // memory.init 0 0: dest=10 src=0 len=3; table.init 0 0: dest=2 src=0 len=1
    body([], [...ic(10), ...ic(0), ...ic(3), 0xfc, 8, 0, 0,
              ...ic(2), ...ic(0), ...ic(1), 0xfc, 12, 0, 0]),
    // data.drop 0; elem.drop 0; memory.init again len 1 -> trap
    body([], [0xfc, 9, 0, 0xfc, 13, 0,
              ...ic(20), ...ic(0), ...ic(1), 0xfc, 8, 0, 0]),
    // memory.fill dest=30 val=65 len=4; memory.copy dest=40 src=30 len=4
    // table.fill idx=0 val=ref.null len=1; table.copy dst=3 src=2 len=1
    body([], [...ic(30), ...ic(65), ...ic(4), 0xfc, 11, 0,
              ...ic(40), ...ic(30), ...ic(4), 0xfc, 10, 0, 0,
              ...ic(0), 0xd0, FUNCREF, ...ic(1), 0xfc, 17, 0,
              ...ic(3), ...ic(2), ...ic(1), 0xfc, 14, 0, 0]),
    body([], [0xfc, 16, 0]), // table.size
    // table.grow ref.null 2 -> old size
    body([], [0xd0, FUNCREF, ...ic(2), 0xfc, 15, 0]),
  ],
  datas: [[0x01, ...vec([88, 89, 90])]],
}));
bulk.exports.run();
T("memory.init", () => String.fromCharCode(
  ...new Uint8Array(bulk.exports.mem.buffer).slice(10, 13)));
T("table.init", () => bulk.exports.tab.get(2)());
T("data.drop-then-init", () => bulk.exports.drop());
bulk.exports.fillCopy();
T("fill-copy", () => String.fromCharCode(
  ...new Uint8Array(bulk.exports.mem.buffer).slice(30, 34)) + "/" +
  String.fromCharCode(
    ...new Uint8Array(bulk.exports.mem.buffer).slice(40, 44)));
T("table.fill-copy", () => bulk.exports.tab.get(0) + "/" +
  bulk.exports.tab.get(3)());
T("table.size", () => bulk.exports.tabSize());
T("table.grow", () => bulk.exports.tabGrow() + "/" +
  bulk.exports.tab.length);

// Start function + imported memory/global mutation
let started = 0;
const startInst = instantiate(mod({
  types: [funcType([], [])],
  imports: [imp("e", "onStart", [0x00, 0])],
  funcs: [[0]],
  start: 1,
  code: [body([], [0x10, 0])],
}), { e: { onStart: () => { started++; } } });
T("start", () => started);
T("start-trap", () => instantiate(mod({
  types: [funcType([], [])],
  funcs: [[0]],
  start: 0,
  code: [body([], [0x00])],
})));

// Imported memory: wasm writes, JS reads; grow from JS
const sharedMem = new WA.Memory({ initial: 1, maximum: 2 });
const memImp = instantiate(mod({
  types: [funcType([], [])],
  imports: [imp("e", "mem", [0x02, ...limits(1, 2)])],
  funcs: [[0]],
  exports: [exp("write", 0, 0), exp("mem", 2, 0)],
  code: [body([], [...ic(0), ...ic(0x2a), 0x3a, 0x00, 0x00])],
}), { e: { mem: sharedMem } });
memImp.exports.write();
T("imported-memory", () => new Uint8Array(sharedMem.buffer)[0] + "/" +
  (memImp.exports.mem === sharedMem));
T("imported-memory-small", () => instantiate(mod({
  imports: [imp("e", "mem", [0x02, ...limits(2)])],
}), { e: { mem: new WA.Memory({ initial: 1 }) } }));

// Multi-memory: two memories, memarg with memidx flag
const multi = instantiate(mod({
  types: [funcType([], [I32])],
  funcs: [[0]],
  memories: [limits(1), limits(1)],
  exports: [exp("run", 0, 0), exp("m0", 2, 0), exp("m1", 2, 1)],
  code: [body([], [
    ...ic(0), ...ic(111), 0x3a, 0x40, 0x01, 0x00, // store8 mem1
    ...ic(0), 0x2d, 0x40, 0x01, 0x00,             // load8_u mem1
  ])],
}));
T("multi-memory", () => multi.exports.run() + "/" +
  new Uint8Array(multi.exports.m0.buffer)[0] + "/" +
  new Uint8Array(multi.exports.m1.buffer)[0]);

// Data segment out of bounds at instantiation
T("data-oob-instantiate", () => instantiate(mod({
  memories: [limits(1)],
  datas: [[0x00, ...ic(65535), 0x0b, ...vec([1, 2])]],
})));
T("elem-oob-instantiate", () => instantiate(mod({
  types: [funcType([], [])],
  funcs: [[0]],
  tables: [[FUNCREF, ...limits(1)]],
  elems: [[0x00, ...ic(1), 0x0b, ...vec([[0]])]],
  code: [body([], [])],
})));
console.log("done");
