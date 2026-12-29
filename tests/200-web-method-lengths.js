// Optional arguments do not count toward WebIDL length.
function nl(f) { return f.name + "/" + f.length; }
console.log(nl(EventTarget.prototype.removeEventListener),
  nl(URLSearchParams.prototype.delete),
  nl(URLSearchParams.prototype.has),
  nl(URLSearchParams.prototype.forEach));
console.log(nl(Headers.prototype.forEach),
  nl(FormData.prototype.append), nl(FormData.prototype.set),
  nl(FormData.prototype.forEach));
console.log(nl(Blob.prototype.slice),
  nl(TextDecoder.prototype.decode),
  nl(AbortController.prototype.abort));
console.log(nl(ReadableStream.prototype.cancel),
  nl(ReadableStream.prototype.getReader),
  nl(ReadableStream.prototype.pipeThrough),
  nl(ReadableStream.prototype.pipeTo),
  nl(WritableStream.prototype.abort));
var u = new URLSearchParams("a=1&a=2&b=3");
u.delete("a", "1");
console.log(u.toString(), u.has("a", "2"), u.has("a", "1"));
