// Round 177 (Node stream): Readable.from preserves object
// chunks (numbers, objects) in object mode; strings and
// Buffers pass through as themselves.
const { Readable } = require("node:stream");
(async () => {
  async function collect(src, options) {
    const out = [];
    for await (const chunk of Readable.from(src, options))
      out.push(chunk);
    return out;
  }
  console.log("nums", JSON.stringify(await collect([1, 2, 3])));
  const obj = { x: 1 };
  const objs = await collect([obj]);
  console.log("obj identity", objs[0] === obj);
  console.log("strings", JSON.stringify(await collect(["a", "b"])));
  const bufs = await collect([Buffer.from("x")]);
  console.log("buffer", Buffer.isBuffer(bufs[0]),
    bufs[0].toString());
  console.log("objectMode",
    Readable.from([1]).readableObjectMode,
    Readable.from(["a"], { objectMode: false })
      .readableObjectMode);
  async function* gen() { yield 1; yield 2; }
  console.log("gen", JSON.stringify(await collect(gen())));
})();
