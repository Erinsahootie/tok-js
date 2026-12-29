// WebIDL prototype members are enumerable; constructor and
// Symbol.toStringTag are not.
function keys(c) { return Object.keys(c.prototype).sort().join(","); }
console.log(keys(Event));
console.log(keys(URL));
console.log(keys(Headers));
console.log(keys(Blob));
console.log(keys(ReadableStream));
console.log(Object.getOwnPropertyDescriptor(
  Event.prototype, "constructor").enumerable,
  Object.getOwnPropertyDescriptor(
    URL.prototype, Symbol.toStringTag).enumerable);
console.log(Object.getOwnPropertyDescriptor(
  AbortSignal.prototype, "reason").enumerable,
  Object.getOwnPropertyDescriptor(
    AbortSignal.prototype, "aborted").enumerable);
