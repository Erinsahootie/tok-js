// %TypedArray% intrinsic: prototype chain + constructor.
var base = Object.getPrototypeOf(Uint8Array.prototype);
console.log(base.constructor.name,
  Object.getPrototypeOf(Uint8Array).name,
  Object.getPrototypeOf(Uint8Array) === base.constructor);
console.log(Uint8Array.prototype.constructor === Uint8Array,
  new Uint8Array(2) instanceof Uint8Array);
console.log(typeof base.set, base.set.name, base.set.length,
  typeof base.subarray, base.subarray.name);
console.log(Object.getOwnPropertyDescriptor(base, "constructor")
  .enumerable);
