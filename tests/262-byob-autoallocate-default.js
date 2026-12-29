// autoAllocateChunkSize: default reads get a byobRequest;
// enqueue to a pending default read delivers whole chunk.
(async () => {
  let n = 0;
  const s1 = new ReadableStream({
    type: "bytes", autoAllocateChunkSize: 4,
    pull(c) {
      n++;
      console.log("pull", n, c.byobRequest.view.byteLength);
      c.byobRequest.view.set([9, 9, 9]);
      c.byobRequest.respond(3);
      c.close();
    }
  });
  const r1 = s1.getReader();
  console.log(r1.constructor.name, [...(await r1.read()).value],
    (await r1.read()).done);

  let c2;
  const s2 = new ReadableStream({
    type: "bytes", autoAllocateChunkSize: 2,
    start(c) { c2 = c; }
  });
  const r2 = s2.getReader();
  const p = r2.read();
  console.log("alloc req", c2.byobRequest.view.byteLength);
  c2.enqueue(new Uint8Array([1, 2, 3, 4]));
  console.log("whole chunk", [...(await p).value],
    "req", c2.byobRequest);

  // Default reader on a byte stream gets Uint8Array chunks
  // whatever view type was enqueued.
  const s3 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([1, 2]));
    c.enqueue(new Uint16Array([0x0304]));
    c.enqueue(new DataView(new Uint8Array([5]).buffer));
    c.close();
  }});
  const r3 = s3.getReader();
  for (;;) {
    const v = await r3.read();
    if (v.done) { console.log("done"); break; }
    console.log(v.value.constructor.name, [...v.value]);
  }
})();
