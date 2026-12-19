// Large wasm linear memory + large ArrayBuffer regression:
// memory.grow to 1 MiB / 4 MiB / 16 MiB under the tok-wasm
// JIT and under the forced interpreter fallback, identical
// stdout under tok-js / Node / Bun. Before native-backed
// ArrayBuffers (prelude __tokBytes), the JS byte array
// (one packed double per byte) trapped the engine at
// ~1 MiB: grow to 16+ pages died "index out of bounds",
// which also blocked Tok->wasm alloc(1000000) and the
// sieve bench under the JIT.
import { WA, T, mod, funcType, exp, imp, body, ic, limits,
         instantiate, I32 } from "./_wasm_helper.mjs";

const stats = () => typeof globalThis.__tokWasmStats ===
  "function" ? __tokWasmStats() : null;

// grow(n)->oldPages, size()->pages, store8(addr,v),
// load8(addr), fill(addr,v,n) via memory.fill
const bytes = mod({
  types: [funcType([I32], [I32]), funcType([], [I32]),
          funcType([I32, I32], []),
          funcType([I32, I32, I32], [])],
  funcs: [0, 1, 2, 0, 3],
  memories: [limits(1)],
  exports: [exp("grow", 0, 0), exp("size", 0, 1),
            exp("store8", 0, 2), exp("load8", 0, 3),
            exp("fill", 0, 4), exp("mem", 2, 0)],
  code: [
    body([], [0x20, 0, 0x40, 0x00]),
    body([], [0x3f, 0x00]),
    body([], [0x20, 0, 0x20, 1, 0x3a, 0x00, 0x00]),
    body([], [0x20, 0, 0x2c, 0x00, 0x00]),
    body([], [0x20, 0, 0x20, 1, 0x20, 2,
              0xfc, 0x0b, 0x00]),
  ],
});

function exercise(tag, inst) {
  const ex = inst.exports;
  T(tag + ".size0", () => ex.size());
  const oldBuf = ex.mem.buffer;
  T(tag + ".grow1MiB", () => ex.grow(15));       // 16 pages
  console.log(tag + ".oldDetached:" + oldBuf.byteLength);
  T(tag + ".size1MiB", () => ex.size());
  ex.store8(1048575, 65);
  T(tag + ".load1MiB", () => ex.load8(1048575));
  console.log(tag + ".jsSees1MiB:" +
    new Uint8Array(ex.mem.buffer)[1048575]);
  T(tag + ".grow4MiB", () => ex.grow(48));       // 64 pages
  ex.store8(4194303, 66);
  T(tag + ".load4MiB", () => ex.load8(4194303));
  T(tag + ".loadKept1MiB", () => ex.load8(1048575));
  T(tag + ".grow16MiB", () => ex.grow(192));     // 256 pages
  T(tag + ".size16MiB", () => ex.size());
  ex.fill(16777200, 67, 16);
  T(tag + ".load16MiB", () => ex.load8(16777215));
  new Uint8Array(ex.mem.buffer)[16777214] = 68;
  T(tag + ".loadJsWritten16MiB", () => ex.load8(16777214));
  T(tag + ".oob16MiB", () => ex.load8(16777216));
  // JS-side grow of the same memory, then native access.
  T(tag + ".jsGrow", () => ex.mem.grow(16));     // 272 pages
  T(tag + ".sizeAfterJsGrow", () => ex.size());
  ex.store8(272 * 65536 - 1, 69);
  T(tag + ".loadAfterJsGrow",
    () => ex.load8(272 * 65536 - 1));
}

exercise("J", instantiate(bytes, {}));

// Import callback observing / mutating large memory
// mid-call (shared backing: no sync copy, still exact).
const bytesImp = mod({
  types: [funcType([I32], [I32]), funcType([], [I32])],
  imports: [imp("env", "f", [0x00, 0x00])],
  funcs: [1],
  memories: [limits(256)],
  exports: [exp("run", 0, 1), exp("mem", 2, 0)],
  code: [body([], [...ic(16777215), ...ic(65),
                    0x3a, 0x00, 0x00,
                    ...ic(16777215), 0x10, 0x00])],
});
let seenByImport = "";
const instImp = instantiate(bytesImp, { env: { f: (addr) => {
  const view = new Uint8Array(instImp.exports.mem.buffer);
  seenByImport = view[addr] + "/" + view.length;
  view[addr] = 66;
  return addr;
} } });
T("I.run", () => instImp.exports.run());
console.log("I.seen:" + seenByImport);
console.log("I.after:" +
  new Uint8Array(instImp.exports.mem.buffer)[16777215]);

// Large ArrayBuffer / views directly.
const buf = new ArrayBuffer(16777216);
const u8 = new Uint8Array(buf);
u8[0] = 1; u8[16777215] = 2;
console.log("B.ends:" + u8[0] + "/" + u8[16777215] +
            "/" + buf.byteLength);
u8.fill(7, 16777210, 16777216);
console.log("B.fill:" + u8[16777210] + "/" + u8[16777215]);
const dv = new DataView(buf);
dv.setUint32(16777212, 0xdeadbeef, true);
console.log("B.dv:" + dv.getUint32(16777212, true).toString(16));
const sliced = buf.slice(16777212);
console.log("B.slice:" + sliced.byteLength + "/" +
  new Uint8Array(sliced)[0]);
const moved = buf.transfer(4194304);
console.log("B.transfer:" + moved.byteLength + "/" +
  buf.byteLength + "/" + buf.detached + "/" +
  new Uint8Array(moved)[0]);
const f64 = new Float64Array(new ArrayBuffer(16777216));
f64[f64.length - 1] = 1.5;
console.log("B.f64:" + f64.length + "/" + f64[f64.length - 1]);
const mem = new WA.Memory({ initial: 256 });
console.log("B.mem16MiB:" + mem.buffer.byteLength);
T("B.memGrow", () => mem.grow(256));
console.log("B.mem32MiB:" + mem.buffer.byteLength);

// Forced interpreter fallback: same exercise, same output.
if (stats()) {
  globalThis.__tokWasmForceFallback = true;
  exercise("F", instantiate(bytes, {}));
  delete globalThis.__tokWasmForceFallback;
  const s = stats();
  console.log("S.nativeRan:" + (s.nativeCalls > 0));
  console.log("S.fallbacks:" + (s.fallbacks > 0));
} else {
  exercise("F", instantiate(bytes, {}));
  console.log("S.nativeRan:true");
  console.log("S.fallbacks:true");
}
