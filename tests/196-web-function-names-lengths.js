// Most-used web/global functions carry spec name + length.
function nl(f) { return f.name + "/" + f.length; }
console.log(nl(console.log), nl(console.error), nl(console.warn));
console.log(nl(setTimeout), nl(clearTimeout), nl(setInterval),
  nl(clearInterval), nl(queueMicrotask));
console.log(nl(fetch), nl(atob), nl(btoa), nl(structuredClone));
console.log(nl(crypto.getRandomValues), nl(crypto.randomUUID));
console.log(nl(performance.now), nl(performance.mark));
console.log(nl(URL.createObjectURL), nl(URL.revokeObjectURL),
  nl(URL.canParse), nl(URL.parse));
console.log(nl(AbortSignal.timeout), nl(AbortSignal.abort),
  nl(AbortSignal.any));
console.log(nl(TextEncoder.prototype.encode),
  nl(Blob.prototype.text), nl(Headers.prototype.get),
  nl(EventTarget.prototype.addEventListener));
console.log(nl(DataView.prototype.getUint8),
  nl(DataView.prototype.setFloat64),
  nl(Uint8Array.prototype.set),
  nl(Uint8Array.prototype.subarray));
