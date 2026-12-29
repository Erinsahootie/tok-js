// Error.isError: DOMException counts, lookalikes do not.
console.log(Error.isError(new Error("x")),
  Error.isError(new TypeError("x")),
  Error.isError(new DOMException("x")),
  Error.isError(new DOMException("x", "AbortError")));
console.log(Error.isError(Object.create(Error.prototype)),
  Error.isError({ name: "Error", message: "x" }),
  Error.isError(null), Error.isError("Error"));
class E extends Error {}
console.log(Error.isError(new E()), new DOMException("x") instanceof Error);
