// class extends EventEmitter / Readable / Writable / Transform
const { EventEmitter } = require("node:events");
const { Readable, Writable, Transform } = require("node:stream");
class Counter extends EventEmitter {
  constructor() { super(); this.count = 0; }
  bump() { this.count++; this.emit("bump", this.count); }
}
const counter = new Counter();
counter.on("bump", (n) => console.log("bump", n));
counter.bump();
counter.bump();
console.log("instanceof", counter instanceof EventEmitter);
class Numbers extends Readable {
  constructor() { super(); this.next = 1; }
  _read() {
    if (this.next > 3) this.push(null);
    else this.push(String(this.next++));
  }
}
class Collect extends Writable {
  constructor() { super(); this.parts = []; }
  _write(chunk, encoding, callback) {
    this.parts.push(chunk.toString());
    callback();
  }
}
class Shout extends Transform {
  _transform(chunk, encoding, callback) {
    callback(null, chunk.toString() + "!");
  }
}
async function main() {
  const collect = new Collect();
  await new Promise((resolve, reject) => {
    new Numbers().pipe(new Shout()).pipe(collect)
      .on("finish", resolve).on("error", reject);
  });
  console.log("subclass-stream", collect.parts.join(","));
}
main();
