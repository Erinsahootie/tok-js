// View types, offsets, element alignment leftovers, and
// respondWithNewView on the descriptor buffer.
(async () => {
  for (const view of [new Uint16Array(2),
      new DataView(new ArrayBuffer(4)), new Int8Array(3)]) {
    const s = new ReadableStream({ type: "bytes", start(c) {
      c.enqueue(new Uint8Array([1, 0, 2, 0])); c.close();
    }});
    const r = s.getReader({ mode: "byob" });
    const v = await r.read(view);
    console.log(v.value.constructor.name, v.value.byteLength,
      [...new Uint8Array(v.value.buffer, v.value.byteOffset,
                          v.value.byteLength)]);
  }

  // Offset view: byobRequest view keeps the offset.
  let c1;
  const s1 = new ReadableStream({ type: "bytes",
    start(c) { c1 = c; } });
  const r1 = s1.getReader({ mode: "byob" });
  const p1 = r1.read(new Uint8Array(new ArrayBuffer(6), 2, 3));
  console.log("req offset", c1.byobRequest.view.byteOffset,
    c1.byobRequest.view.byteLength,
    c1.byobRequest.view.buffer.byteLength);
  c1.byobRequest.view.set([7, 8]);
  c1.byobRequest.respond(2);
  const v1 = await p1;
  console.log([...v1.value], v1.value.byteOffset,
    v1.value.buffer.byteLength);

  // respond(3) into a Uint16Array view delivers one
  // element; the third byte queues for the next read.
  let c2;
  const s2 = new ReadableStream({ type: "bytes",
    start(c) { c2 = c; } });
  const r2 = s2.getReader({ mode: "byob" });
  const p2 = r2.read(new Uint16Array(2));
  c2.byobRequest.view.set([1, 2, 3]);
  c2.byobRequest.respond(3);
  const v2 = await p2;
  console.log(v2.value.byteLength,
    [...new Uint8Array(v2.value.buffer)],
    [...(await r2.read(new Uint8Array(4))).value]);

  // Enqueued unaligned tail stays queued.
  const s3 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([1, 2, 3])); c.close();
  }});
  const r3 = s3.getReader({ mode: "byob" });
  console.log((await r3.read(new Uint16Array(2))).value.byteLength,
    [...(await r3.read(new Uint8Array(4))).value]);

  // respondWithNewView with a view on the request buffer,
  // including a partial-min step.
  let c4;
  const s4 = new ReadableStream({ type: "bytes",
    start(c) { c4 = c; } });
  const r4 = s4.getReader({ mode: "byob" });
  const p4 = r4.read(new Uint8Array(4), { min: 3 });
  let req = c4.byobRequest;
  let nv = new Uint8Array(req.view.buffer, 0, 1);
  nv.set([1]);
  req.respondWithNewView(nv);
  console.log("partial req", c4.byobRequest.view.byteOffset,
    c4.byobRequest.view.byteLength);
  req = c4.byobRequest;
  nv = new Uint8Array(req.view.buffer, 1, 2);
  nv.set([2, 3]);
  req.respondWithNewView(nv);
  console.log([...(await p4).value]);
})();
