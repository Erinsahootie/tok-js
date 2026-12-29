// BYOB interfaces carry spec shape (byte-stream use itself
// is not implemented in tok-js yet; shape only here).
console.log(ReadableStreamBYOBReader.length,
  Object.keys(ReadableStreamBYOBReader.prototype).sort().join(","));
console.log(Object.keys(ReadableByteStreamController.prototype)
  .sort().join(","));
console.log(Object.keys(ReadableStreamBYOBRequest.prototype)
  .sort().join(","),
  ReadableStreamBYOBRequest.prototype.respond.length,
  ReadableStreamBYOBRequest.prototype.respondWithNewView.length);
