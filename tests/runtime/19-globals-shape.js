// WinterTC interface presence + shape
const interfaces = [
  "AbortController", "AbortSignal", "Event", "EventTarget",
  "CustomEvent", "MessageChannel", "MessageEvent", "MessagePort",
  "DOMException", "Headers", "Request", "Response", "FormData",
  "Blob", "File", "CompressionStream", "DecompressionStream",
  "ReadableStream", "WritableStream", "TransformStream",
  "ReadableStreamDefaultReader", "ReadableStreamDefaultController",
  "WritableStreamDefaultWriter", "WritableStreamDefaultController",
  "TransformStreamDefaultController", "ByteLengthQueuingStrategy",
  "CountQueuingStrategy", "TextDecoder", "TextEncoder",
  "TextDecoderStream", "TextEncoderStream", "URL", "URLSearchParams",
  "URLPattern", "Crypto", "CryptoKey", "SubtleCrypto", "Performance",
  "ArrayBuffer", "DataView", "Uint8Array", "Int32Array",
  "Float64Array", "BigInt64Array", "BroadcastChannel"
];
console.log(interfaces.filter((n) => typeof globalThis[n] !== "function")
  .join(",") || "all-interfaces-present");
const fns = ["atob", "btoa", "clearTimeout", "clearInterval",
  "queueMicrotask", "setTimeout", "setInterval", "structuredClone",
  "fetch"];
console.log(fns.filter((n) => typeof globalThis[n] !== "function")
  .join(",") || "all-functions-present");
console.log(typeof console, typeof crypto, typeof performance,
  typeof navigator, typeof globalThis);
console.log(new Event("x") instanceof Event,
  new URL("https://example.com") instanceof URL,
  new Headers() instanceof Headers,
  new Blob([]) instanceof Blob,
  new TextEncoder() instanceof TextEncoder);
console.log(Object.prototype.toString.call(new Headers()),
  Object.prototype.toString.call(new Blob([])),
  Object.prototype.toString.call(new URLSearchParams()));
try { Event("x"); console.log("no-throw"); }
catch (e) { console.log("requires-new", e.name); }
try { new Crypto(); console.log("no-throw"); }
catch (e) { console.log("illegal-ctor", e.name); }
