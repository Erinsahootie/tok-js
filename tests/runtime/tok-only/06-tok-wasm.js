// tok-wasm host-side proof: native compilation stats,
// exact interpreter-identical trap messages, reason-coded
// interpreter fallback, and bridge globals not leaking to
// user code. (Deopt lines go to stderr, not compared.)
"use strict";
console.log("bridge-hidden",
  typeof globalThis.__tokWasm,
  typeof globalThis.__tokWasmBytes,
  typeof globalThis.__tokBytes);

// add(i32,i32)->i32 exported
var addBytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0,
  7, 7, 1, 3, 97, 100, 100, 0, 0,
  10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11]);
var add = new WebAssembly.Instance(
  new WebAssembly.Module(addBytes), {}).exports.add;
console.log("add", add(40, 2));

// div + unreachable traps, exact family messages
var trapBytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  1, 10, 2, 96, 2, 127, 127, 1, 127, 96, 0, 0,
  3, 3, 2, 0, 1,
  7, 11, 2, 3, 100, 105, 118, 0, 0, 1, 117, 0, 1,
  10, 13, 2, 7, 0, 32, 0, 32, 1, 109, 11, 3, 0, 0, 11]);
var traps = new WebAssembly.Instance(
  new WebAssembly.Module(trapBytes), {}).exports;
try { traps.div(1, 0); } catch (e) {
  console.log("div-trap", e.name, e.message);
}
try { traps.u(); } catch (e) {
  console.log("unreach-trap", e.name, e.message);
}

// externref global: ineligible (table/ref), interpreter
// fallback with identical result
var refBytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  1, 5, 1, 96, 0, 1, 127,
  3, 2, 1, 0,
  6, 6, 1, 111, 1, 208, 111, 11,
  7, 6, 1, 2, 103, 111, 0, 0,
  10, 6, 1, 4, 0, 65, 7, 11]);
var go = new WebAssembly.Instance(
  new WebAssembly.Module(refBytes), {}).exports.go;
console.log("fallback-result", go());

var s = __tokWasmStats();
console.log("stats", s.modulesCompiled, s.instances,
  s.nativeCalls, s.hostEvents, s.deopts, s.lastReason,
  s.traps, s.fallbacks, s.syncBytes);
