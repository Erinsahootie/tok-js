// BYOB validation errors match Node's constructors/messages.
(async () => {
  const show = (label, fn) => {
    try { fn(); console.log(label, "ok"); }
    catch (e) { console.log(label, e.constructor.name, e.message); }
  };
  show("type", () => new ReadableStream({ type: "bogus" }));
  show("autoalloc0", () => new ReadableStream(
    { type: "bytes", autoAllocateChunkSize: 0 }));
  show("strategy-size", () => new ReadableStream(
    { type: "bytes" }, new ByteLengthQueuingStrategy(
      { highWaterMark: 10 })));
  show("mode-default", () => new ReadableStream({ type: "bytes" })
    .getReader({ mode: "default" }));
  show("byob-on-default", () => new ReadableStream({})
    .getReader({ mode: "byob" }));
  show("byob-ctor-default", () =>
    new ReadableStreamBYOBReader(new ReadableStream({})));

  let c;
  const s = new ReadableStream({ type: "bytes",
    start(x) { c = x; } });
  show("enqueue-string", () => c.enqueue("hi"));
  show("enqueue-buffer", () => c.enqueue(new ArrayBuffer(2)));
  show("enqueue-empty", () => c.enqueue(new Uint8Array(0)));
  const r = s.getReader({ mode: "byob" });
  for (const [label, view, opts] of [
    ["read-undefined", undefined, undefined],
    ["read-object", {}, undefined],
    ["read-empty", new Uint8Array(0), undefined],
    ["min-zero", new Uint8Array(4), { min: 0 }],
    ["min-float", new Uint8Array(4), { min: 1.5 }],
    ["min-string", new Uint8Array(4), { min: "2" }],
    ["min-too-big", new Uint8Array(4), { min: 5 }],
    ["min-u16", new Uint16Array(2), { min: 3 }]
  ]) {
    try { await r.read(view, opts); console.log(label, "ok"); }
    catch (e) { console.log(label, e.constructor.name, e.message); }
  }
  // Fresh stream for the remaining respond checks.
  for (const [label, n] of [["respond-big", 5],
      ["respond-zero", 0], ["respond-null", null]]) {
    let cx;
    const sx = new ReadableStream({ type: "bytes",
      start(x) { cx = x; } });
    const rx = sx.getReader({ mode: "byob" });
    const px = rx.read(new Uint8Array(4));
    px.catch(() => {});
    show(label, () => cx.byobRequest.respond(n));
    await rx.cancel();
  }
  let c9;
  const s9 = new ReadableStream({ type: "bytes",
    start(x) { c9 = x; } });
  const r9 = s9.getReader({ mode: "byob" });
  const p9 = r9.read(new Uint8Array(4));
  p9.catch(() => {});
  show("respondWithNewView-other-buffer", () =>
    c9.byobRequest.respondWithNewView(new Uint8Array([5, 6])));
  await r9.cancel();
})();
