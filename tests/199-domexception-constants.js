// DOMException legacy constants exact + locked; name/message
// are prototype getters, not own properties.
console.log(DOMException.INDEX_SIZE_ERR,
  DOMException.DOMSTRING_SIZE_ERR, DOMException.NO_DATA_ALLOWED_ERR,
  DOMException.INUSE_ATTRIBUTE_ERR, DOMException.VALIDATION_ERR,
  DOMException.URL_MISMATCH_ERR, DOMException.DATA_CLONE_ERR);
console.log(DOMException.prototype.NOT_FOUND_ERR,
  Object.getOwnPropertyDescriptor(DOMException, "ABORT_ERR").writable,
  Object.getOwnPropertyDescriptor(
    DOMException.prototype, "ABORT_ERR").configurable);
var d = new DOMException("gone", "NotFoundError");
console.log(d.name, d.message, d.code,
  Object.prototype.hasOwnProperty.call(d, "name"),
  Object.prototype.hasOwnProperty.call(d, "message"));
d.name = "Other";
console.log(d.name, d instanceof Error, Error.isError(d));
console.log(new DOMException().name, new DOMException().message,
  new DOMException("x", "AbortError").code);
