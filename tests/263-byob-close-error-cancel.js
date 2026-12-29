// Close/error/cancel against pending BYOB reads.
(async () => {
  // close() with a pending BYOB read: respond(0) ends it.
  let c1;
  const s1 = new ReadableStream({ type: "bytes",
    start(c) { c1 = c; } });
  const r1 = s1.getReader({ mode: "byob" });
  const p1 = r1.read(new Uint8Array(3));
  c1.close();
  console.log("after close req", !!c1.byobRequest, c1.desiredSize);
  c1.byobRequest.respond(0);
  const v1 = await p1;
  console.log(v1.done, v1.value.byteLength, c1.byobRequest);

  // Partial min fill, then close + respond(0): done with
  // the partial bytes.
  let c2;
  const s2 = new ReadableStream({ type: "bytes",
    start(c) { c2 = c; } });
  const r2 = s2.getReader({ mode: "byob" });
  const p2 = r2.read(new Uint8Array(4), { min: 3 });
  c2.enqueue(new Uint8Array([1, 2]));
  c2.close();
  c2.byobRequest.respond(0);
  const v2 = await p2;
  console.log(v2.done, [...v2.value]);

  // error() rejects the pending read and closed.
  let c3;
  const s3 = new ReadableStream({ type: "bytes",
    start(c) { c3 = c; } });
  const r3 = s3.getReader({ mode: "byob" });
  const p3 = r3.read(new Uint8Array(3));
  c3.error(new Error("boom"));
  try { await p3; } catch (e) { console.log("read err", e.message); }
  try { await r3.closed; } catch (e) {
    console.log("closed err", e.message, "req", c3.byobRequest);
  }
  try { await r3.read(new Uint8Array(1)); } catch (e) {
    console.log("read after error", e.message);
  }

  // cancel() resolves pending BYOB read value undefined.
  let cancelled = null;
  const s4 = new ReadableStream({ type: "bytes",
    cancel(reason) { cancelled = reason; } });
  const r4 = s4.getReader({ mode: "byob" });
  const p4 = r4.read(new Uint8Array(3));
  await r4.cancel("why");
  const v4 = await p4;
  console.log(v4.done, v4.value, cancelled);
  await r4.closed;
  console.log("cancel closed ok");
})();
