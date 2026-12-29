// Pull timing and desiredSize backpressure on byte streams.
(async () => {
  const order = [];
  let c1;
  const s1 = new ReadableStream({
    type: "bytes",
    start(c) { c1 = c; order.push("start"); },
    pull(c) { order.push("pull ds=" + c.desiredSize); }
  }, { highWaterMark: 10 });
  order.push("ctor");
  await new Promise(r => setTimeout(r, 5));
  order.push("later");
  c1.enqueue(new Uint8Array(3));
  order.push("after-enqueue ds=" + c1.desiredSize);
  console.log(order.join(" | "));

  // Pull keeps being called while desiredSize > 0.
  const pulls = [];
  let c2;
  const s2 = new ReadableStream({
    type: "bytes",
    start(c) { c2 = c; },
    pull(c) {
      pulls.push(c.desiredSize);
      c.enqueue(new Uint8Array([1, 2, 3]));
    }
  }, { highWaterMark: 5 });
  await new Promise(r => setTimeout(r, 5));
  console.log("hwm pulls", pulls.join(","), "ds", c2.desiredSize);
  await s2.cancel();

  // min fill loop driven by pull + partial respond.
  let n = 0;
  const s3 = new ReadableStream({
    type: "bytes",
    pull(c) {
      n++;
      console.log("pull", n, c.byobRequest.view.byteLength,
        c.byobRequest.view.byteOffset);
      c.byobRequest.view.set([n]);
      c.byobRequest.respond(1);
      if (n === 3) c.close();
    }
  });
  const r3 = s3.getReader({ mode: "byob" });
  console.log([...(await r3.read(new Uint8Array(4),
    { min: 3 })).value]);
  const done = await r3.read(new Uint8Array(4));
  console.log(done.done, done.value.byteLength);
})();
