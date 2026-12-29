// Blob.textStream and ReadableStream.values/asyncIterator.
console.log(typeof Blob.prototype.textStream,
  Blob.prototype.textStream.length,
  typeof ReadableStream.prototype.values,
  ReadableStream.prototype.values.length,
  ReadableStream.prototype[Symbol.asyncIterator] ===
    ReadableStream.prototype.values);
(async function () {
  var out = "";
  for await (var chunk of new Blob(["hello ", "world"]).textStream())
    out += chunk;
  console.log(out);
  var s = new ReadableStream({
    start: function (c) { c.enqueue(1); c.enqueue(2); c.close(); }
  });
  var seen = [];
  for await (var v of s.values()) seen.push(v);
  console.log(seen.join(","));
})();
