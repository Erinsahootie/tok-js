// atob/btoa + DOMException shape
console.log(btoa("hello"), atob("aGVsbG8="));
console.log(btoa(""), atob(""));
console.log(atob(btoa("\x00\xff\x80abc")).length);
try { atob("!!!"); console.log("no-throw"); }
catch (e) { console.log("atob-err", e.name, e instanceof DOMException); }
try { btoa("€"); console.log("no-throw"); }
catch (e) { console.log("btoa-err", e.name); }
const abort = new DOMException("stopped", "AbortError");
console.log(abort.name, abort.message, abort.code,
  abort instanceof Error, abort instanceof DOMException);
console.log(new DOMException().name, new DOMException().message === "",
  new DOMException("x", "NotFoundError").code);
console.log(DOMException.ABORT_ERR, DOMException.NOT_FOUND_ERR);
