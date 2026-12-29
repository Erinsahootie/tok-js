// BYOB byte stream: pull sees byobRequest, respond fills
// the reader's (transferred) view.
(async () => {
  let controller;
  const order = [];
  const stream = new ReadableStream({
    type: "bytes",
    start(c) { controller = c; order.push("start"); },
    pull(c) {
      order.push("pull req=" +
        (c.byobRequest ? c.byobRequest.view.byteLength : null) +
        " ds=" + c.desiredSize);
      if (c.byobRequest) {
        c.byobRequest.view.set([65, 66]);
        c.byobRequest.respond(2);
        c.close();
      }
    }
  });
  order.push("ctor ds=" + controller.desiredSize +
    " req=" + controller.byobRequest +
    " ctrl=" + controller.constructor.name);
  const reader = stream.getReader({ mode: "byob" });
  console.log(reader.constructor.name, stream.locked);
  const view = new Uint8Array(4);
  const first = await reader.read(view);
  console.log(order.join(" | "));
  console.log(first.done, [...first.value],
    first.value.byteOffset, first.value.buffer.byteLength,
    "origDetached=" + (view.byteLength === 0),
    "reqAfter=" + controller.byobRequest);
  const second = await reader.read(new Uint8Array(4));
  console.log(second.done, second.value.byteLength,
    second.value.constructor.name);
  await reader.closed;
  console.log("closed ok");
})();
