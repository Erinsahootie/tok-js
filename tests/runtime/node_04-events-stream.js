// EventEmitter + stream basics
const { EventEmitter, once } = require("node:events");
const { Readable, Writable, Transform, PassThrough, pipeline, finished } =
  require("node:stream");
const ee = new EventEmitter();
let total = 0;
ee.on("x", (v) => { total += v; });
ee.once("x", (v) => { total += 10; });
console.log(ee.emit("x", 1), ee.emit("x", 2), total,
  ee.listenerCount("x"), ee.eventNames().join(","));
const handler = () => { total += 100; };
ee.on("y", handler);
ee.off("y", handler);
console.log(ee.emit("y"), total);
try {
  new EventEmitter().emit("error", new Error("boom"));
  console.log("no-throw");
} catch (e) { console.log("error-throw", e.message); }
async function main() {
  const oncePromise = once(ee, "z");
  ee.emit("z", 7, 8);
  console.log("once", (await oncePromise).join(","));
  const chunks = [];
  const readable = Readable.from(["ab", "cd", "ef"]);
  for await (const chunk of readable) chunks.push(chunk.toString());
  console.log("readable-from", chunks.join("|"));
  const written = [];
  const writable = new Writable({
    write(chunk, encoding, callback) {
      written.push(chunk.toString());
      callback();
    }
  });
  await new Promise((resolve, reject) => {
    pipeline(Readable.from(["hello ", "stream"]), writable,
      (err) => err ? reject(err) : resolve());
  });
  console.log("pipeline", written.join(""));
  const upper = new Transform({
    transform(chunk, encoding, callback) {
      callback(null, chunk.toString().toUpperCase());
    }
  });
  const pass = new PassThrough();
  const collected = [];
  pass.on("data", (chunk) => collected.push(chunk.toString()));
  const done = new Promise((resolve) => pass.on("end", resolve));
  Readable.from(["a", "b"]).pipe(upper).pipe(pass);
  await done;
  console.log("transform", collected.join(""));
  const manual = new Readable();
  const manualChunks = [];
  manual.on("data", (chunk) => manualChunks.push(chunk.toString()));
  const manualDone = new Promise((resolve) => manual.on("end", resolve));
  manual.push("one");
  manual.push(Buffer.from("two"));
  manual.push(null);
  await manualDone;
  console.log("manual", manualChunks.join(","));
  const fin = new PassThrough();
  const finPromise = new Promise((resolve, reject) => {
    finished(fin, (err) => err ? reject(err) : resolve("finished-ok"));
  });
  fin.end("x");
  fin.resume();
  console.log(await finPromise);
}
main();
