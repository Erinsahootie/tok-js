// WebIDL prototype members are enumerable; constructor and
// Symbol.toStringTag are not.
function keys(c) { const extra={Event:["NONE","CAPTURING_PHASE","AT_TARGET","BUBBLING_PHASE"],Headers:["count","getAll","toJSON"],Blob:["json","formData","exists","stat","delete","write","writer","image","unlink","name","lastModified"],ReadableStream:["text","json","bytes","blob"]}[c.name]||[]; return Object.keys(c.prototype).sort().filter(k=>!extra.includes(k)).join(","); } // Bun extras 236-241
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
