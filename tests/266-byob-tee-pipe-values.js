// Tee branches of a byte stream are byte streams; pipeTo
// and async iteration work over BYOB-capable sources.
(async () => {
  const s = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([1, 2, 3])); c.close();
  }});
  const [a, b] = s.tee();
  const ra = a.getReader({ mode: "byob" });
  console.log("tee byob", [...(await ra.read(new Uint8Array(2))).value],
    [...(await ra.read(new Uint8Array(2))).value]);
  const rb = b.getReader();
  console.log("tee default", [...(await rb.read()).value],
    (await rb.read()).done);

  // Empty tee branch BYOB read resolves done on close.
  let c2;
  const s2 = new ReadableStream({ type: "bytes",
    start(c) { c2 = c; } });
  const [a2] = s2.tee();
  const r2 = a2.getReader({ mode: "byob" });
  const p2 = r2.read(new Uint8Array(2));
  c2.close();
  const v2 = await p2;
  console.log("tee empty", v2.done, v2.value.byteLength);

  const s3 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([4, 5])); c.close();
  }});
  const chunks = [];
  for await (const chunk of s3) chunks.push([...chunk]);
  console.log("values", JSON.stringify(chunks));

  const s4 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([6, 7])); c.close();
  }});
  const written = [];
  await s4.pipeTo(new WritableStream({
    write(chunk) { written.push([...chunk]); }
  }));
  console.log("pipeTo", JSON.stringify(written));

  // releaseLock rejects a pending BYOB read; a fresh
  // reader can then attach.
  const s5 = new ReadableStream({ type: "bytes", start(c) {
    c.enqueue(new Uint8Array([8]));
  }});
  const r5 = s5.getReader({ mode: "byob" });
  console.log([...(await r5.read(new Uint8Array(1))).value]);
  const p5 = r5.read(new Uint8Array(1));
  r5.releaseLock();
  try { await p5; } catch (e) {
    console.log("released read", e.constructor.name, e.message);
  }
  console.log("locked after release", s5.locked);
  const r6 = s5.getReader({ mode: "byob" });
  console.log("reattached", r6.constructor.name, s5.locked);
  await r6.cancel();
})();
