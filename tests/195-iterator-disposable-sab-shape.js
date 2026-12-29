// Iterator/DisposableStack/SAB prototype shape + tags.
function shape(c) {
  var d = Object.getOwnPropertyDescriptor(c, "prototype");
  return c.name + " len=" + c.length + " w=" + d.writable +
    " e=" + d.enumerable + " c=" + d.configurable;
}
console.log(shape(Iterator), shape(DisposableStack),
  shape(AsyncDisposableStack), shape(SharedArrayBuffer));
console.log(Iterator.prototype[Symbol.toStringTag],
  Object.prototype.toString.call([].values()),
  Object.prototype.toString.call(new Map().keys()),
  Object.prototype.toString.call(new Set().values()));
console.log(SharedArrayBuffer.prototype.constructor ===
  SharedArrayBuffer,
  SharedArrayBuffer[Symbol.species] === SharedArrayBuffer,
  new SharedArrayBuffer(8).byteLength);
var s = new DisposableStack();
console.log(s.disposed, typeof s.dispose);
s.dispose();
console.log(s.disposed);
