// BYOB request identity/invalidation, enqueue detach,
// locked streams, prototype shape.
(async () => {
  let c;
  const s = new ReadableStream({ type: "bytes",
    start(x) { c = x; } });
  console.log(c instanceof ReadableByteStreamController,
    Object.getPrototypeOf(c) ===
      ReadableByteStreamController.prototype);
  const r = s.getReader({ mode: "byob" });
  console.log(r instanceof ReadableStreamBYOBReader);
  try { s.getReader(); } catch (e) {
    console.log("locked", e.constructor.name, e.message);
  }
  const p = r.read(new Uint8Array(2));
  const req = c.byobRequest;
  console.log("same req", c.byobRequest === req,
    req instanceof ReadableStreamBYOBRequest,
    req.view.constructor.name);
  req.view.set([1]);
  req.respond(1);
  console.log([...(await p).value], "req after", c.byobRequest,
    "stale view", req.view);
  try { req.respond(1); } catch (e) {
    console.log("stale respond", e.constructor.name, e.message);
  }

  // Enqueue transfers (detaches) the chunk's buffer.
  const chunk = new Uint8Array([5, 6]);
  c.enqueue(chunk);
  console.log("chunk detached", chunk.byteLength,
    [...(await r.read(new Uint8Array(4))).value]);
  r.releaseLock();
  console.log("unlocked", s.locked);
  try { await r.closed; } catch (e) {
    console.log("closed after release", e.constructor.name);
  }
  await s.cancel();
  console.log("done");
})();
