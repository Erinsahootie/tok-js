// Web interface constructors: locked prototype, spec length
// (MessagePort/MessageChannel keep writable prototype).
function shape(c) {
  var d = Object.getOwnPropertyDescriptor(c, "prototype");
  return c.name + " len=" + c.length + " w=" + d.writable +
    " e=" + d.enumerable + " c=" + d.configurable +
    " ctor=" + (c.prototype.constructor === c);
}
[DOMException, Event, EventTarget, TextEncoder, TextDecoder,
 URLSearchParams, URL, Headers, Blob, File, FormData,
 Request, Response, ReadableStream, WritableStream,
 TransformStream, TextEncoderStream, TextDecoderStream,
 AbortController, BroadcastChannel, MessagePort,
 MessageChannel].forEach(function (c) {
  console.log(shape(c));
});
