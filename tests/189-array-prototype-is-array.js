// Array.prototype is itself an (empty) array exotic object.
console.log(Array.isArray(Array.prototype),
  Array.prototype.length,
  Object.prototype.toString.call(Array.prototype));
var d = Object.getOwnPropertyDescriptor(Array.prototype, "length");
console.log(d.value, d.writable, d.enumerable, d.configurable);
console.log([].concat(Array.prototype).length,
  Array.prototype.map(function (x) { return x; }).length);
console.log(Object.getPrototypeOf(Array.prototype) ===
  Object.prototype);
