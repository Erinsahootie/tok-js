// Enqueue fills BYOB descriptors, splitting chunks and
// honouring min across partial fills.
(async () => {
  const s1 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([1, 2, 3, 4, 5])); c.close();
  }});
  const r1 = s1.getReader({ mode: "byob" });
  for (let i = 0; i < 4; i++) {
    const v = await r1.read(new Uint8Array(2));
    console.log(v.done, [...v.value]);
  }

  let c2;
  const s2 = new ReadableStream({ type: "bytes",
    start(c) { c2 = c; } });
  const r2 = s2.getReader({ mode: "byob" });
  const p = r2.read(new Uint8Array(4), { min: 3 });
  c2.enqueue(new Uint8Array([1, 2]));
  console.log("partial req", c2.byobRequest.view.byteLength,
    c2.byobRequest.view.byteOffset);
  c2.enqueue(new Uint8Array([3, 4, 5]));
  console.log("min filled", [...(await p).value],
    [...(await r2.read(new Uint8Array(4))).value]);

  // Two pending reads are filled in order; enqueue while
  // a BYOB read is pending fills it instead of queueing.
  let c3;
  const s3 = new ReadableStream({ type: "bytes",
    start(c) { c3 = c; } });
  const r3 = s3.getReader({ mode: "byob" });
  const p1 = r3.read(new Uint8Array(2));
  const p2 = r3.read(new Uint8Array(2));
  console.log("req len", c3.byobRequest.view.byteLength);
  c3.byobRequest.view.set([1, 2]);
  c3.byobRequest.respond(2);
  console.log("next req", c3.byobRequest.view.byteLength);
  c3.enqueue(new Uint8Array([3]));
  console.log([...(await p1).value], [...(await p2).value],
    "reqAfter", c3.byobRequest);
})();
