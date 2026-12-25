// SuppressedError
const se = new SuppressedError(new Error("a"), new Error("b"), "msg");
console.log(se.name, se.message, se.error.message, se.suppressed.message,
  se instanceof Error, se instanceof SuppressedError, Error.isError(se));
console.log(Object.getOwnPropertyNames(se), se.stack.split("\n")[0]);
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(se, 'error')));
const se2 = SuppressedError("e", "s");
console.log(se2.name, JSON.stringify(se2.message), se2.error, se2.suppressed);
const se3 = new SuppressedError(1, 2, 3);
console.log(se3.message, typeof se3.message);
console.log(SuppressedError.prototype.name,
  JSON.stringify(SuppressedError.prototype.message),
  Object.getPrototypeOf(SuppressedError.prototype) === Error.prototype,
  SuppressedError.length, SuppressedError.name);
console.log(Object.getOwnPropertyNames(SuppressedError),
  Object.getOwnPropertyNames(SuppressedError.prototype));
console.log(String(se));
