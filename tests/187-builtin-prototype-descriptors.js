// Builtin constructor "prototype" is non-writable,
// non-enumerable, non-configurable (generator ctors:
// configurable). Sloppy assignment is a no-op.
function d(c) {
  var x = Object.getOwnPropertyDescriptor(c, "prototype");
  return [x.writable, x.enumerable, x.configurable].join(",");
}
[Object, Function, Array, String, Number, Boolean, Symbol,
 BigInt, Promise, Map, Set, WeakMap, WeakSet, Date, RegExp,
 Error, TypeError, AggregateError, ArrayBuffer, DataView,
 Uint8Array, WeakRef, FinalizationRegistry, Iterator,
 DisposableStack, AsyncDisposableStack, SharedArrayBuffer,
 SuppressedError].forEach(function (c) {
  console.log(c.name, d(c), c.prototype.constructor === c);
});
var GF = Object.getPrototypeOf(function* () {}).constructor;
var AF = Object.getPrototypeOf(async function () {}).constructor;
var AGF = Object.getPrototypeOf(async function* () {}).constructor;
console.log("gen-ctor", d(GF), d(AF), d(AGF));
var p = Array.prototype;
Array.prototype = {};
console.log("assign-noop", Array.prototype === p);
console.log("delete", delete Array.prototype,
  Array.prototype === p);
