// QueuingStrategy highWaterMark is a prototype getter;
// CompressionStream readable/writable are own prototype
// accessors.
var q = new CountQueuingStrategy({ highWaterMark: 2 });
console.log(q.highWaterMark, q.size("x"),
  Object.getOwnPropertyNames(q).length,
  Object.keys(CountQueuingStrategy.prototype).sort().join(","));
var b = new ByteLengthQueuingStrategy({ highWaterMark: 10 });
console.log(b.highWaterMark, b.size(new Uint8Array(3)),
  Object.keys(ByteLengthQueuingStrategy.prototype).sort().join(","));
console.log(Object.keys(CompressionStream.prototype).sort().join(","),
  Object.keys(DecompressionStream.prototype).sort().join(","));
var c = new CompressionStream("gzip");
console.log(c.readable instanceof ReadableStream,
  c.writable instanceof WritableStream,
  Object.getOwnPropertyNames(c).length);
