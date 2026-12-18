// ReadableStream / WritableStream / TransformStream
async function main() {
  const source = new ReadableStream({
    start(controller) {
      controller.enqueue("a");
      controller.enqueue("b");
      controller.close();
    }
  });
  const reader = source.getReader();
  console.log(source.locked);
  console.log((await reader.read()).value);
  console.log((await reader.read()).value);
  const done = await reader.read();
  console.log(done.done, done.value);
  reader.releaseLock();
  console.log(source.locked);

  let pullCount = 0;
  const pulled = new ReadableStream({
    pull(controller) {
      pullCount++;
      if (pullCount <= 3) controller.enqueue(pullCount);
      else controller.close();
    }
  });
  const values = [];
  for await (const value of pulled) values.push(value);
  console.log(values.join(","));

  const [branch1, branch2] = new ReadableStream({
    start(c) { c.enqueue(1); c.enqueue(2); c.close(); }
  }).tee();
  const readAll = async (stream) => {
    const out = [];
    for await (const v of stream) out.push(v);
    return out.join("-");
  };
  console.log(await readAll(branch1), await readAll(branch2));

  const written = [];
  const sink = new WritableStream({
    write(chunk) { written.push(chunk); },
    close() { written.push("closed"); }
  });
  const writer = sink.getWriter();
  console.log(sink.locked, writer.desiredSize);
  await writer.write("x");
  await writer.write("y");
  await writer.close();
  console.log(written.join(","), (await writer.closed) === undefined);
  writer.releaseLock();

  const upper = new TransformStream({
    transform(chunk, controller) { controller.enqueue(chunk.toUpperCase()); },
    flush(controller) { controller.enqueue("!"); }
  });
  const piped = new ReadableStream({
    start(c) { c.enqueue("hi"); c.close(); }
  }).pipeThrough(upper);
  console.log(await readAll(piped));

  const collected = [];
  await new ReadableStream({
    start(c) { c.enqueue(1); c.enqueue(2); c.close(); }
  }).pipeTo(new WritableStream({ write(chunk) { collected.push(chunk); } }));
  console.log(collected.join("+"));

  const errored = new ReadableStream({
    start(c) { c.error(new Error("stream-boom")); }
  });
  try { await errored.getReader().read(); console.log("no-throw"); }
  catch (e) { console.log("stream-error", e.message); }

  let cancelled = "";
  const cancellable = new ReadableStream({
    cancel(reason) { cancelled = reason; }
  });
  await cancellable.cancel("bye");
  console.log("cancelled", cancelled);

  const fromValues = [];
  for await (const v of ReadableStream.from([7, 8])) fromValues.push(v);
  console.log(fromValues.join(","));

  const textStream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode("hé"));
      c.enqueue(new TextEncoder().encode("llo"));
      c.close();
    }
  }).pipeThrough(new TextDecoderStream());
  console.log(await readAll(textStream));
  console.log(new CountQueuingStrategy({ highWaterMark: 5 }).highWaterMark,
    new ByteLengthQueuingStrategy({ highWaterMark: 9 }).size(
      new Uint8Array(4)));
  try {
    new ReadableStream().getReader({ mode: "byob" });
    console.log("byob-ok");
  } catch (e) { console.log("byob", e.name); }
}
main();
