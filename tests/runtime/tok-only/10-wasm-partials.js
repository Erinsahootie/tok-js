// RT3 honest partials: features Node/Bun support that
// tok-js WebAssembly rejects with CompileError/TypeError
// instead of mis-executing. Tok-only pins (see
// docs/RUNTIME-COMPAT.md RT3 partials list).
function T(label, fn) {
  try { console.log(label + ":" + String(fn())); }
  catch (e) { console.log(label + ":throw:" + e.name); }
}
var WA = WebAssembly;
// SIMD: (module (func (result v128) v128.const i32x4 0 0 0 0))
T("simd-validate", function () {
  return WA.validate(new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    1, 5, 1, 0x60, 0, 1, 0x7b,
    3, 2, 1, 0,
    10, 22, 1, 20, 0, 0xfd, 12, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0x0b]));
});
// Shared memory constructor (threads)
T("shared-memory", function () {
  return new WA.Memory({ initial: 1, maximum: 2, shared: true });
});
// memory64: (module (memory i64 1))
T("memory64-validate", function () {
  return WA.validate(new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 5, 4, 1, 0x04, 1]));
});
// GC type section: (module (type (struct)))
T("gc-validate", function () {
  return WA.validate(new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 0x5f, 0]));
});
// Legacy exception opcode try (0x06)
T("legacy-eh-validate", function () {
  return WA.validate(new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0,
    10, 8, 1, 6, 0, 0x06, 0x40, 0x07, 0x0b, 0x0b]));
});
// JSPI promising absent
T("promising", function () { return typeof WA.promising; });
// Memory allocation cap (1 GiB): initial 20000 pages
T("memory-cap", function () {
  return new WA.Memory({ initial: 20000 });
});
console.log("done");
