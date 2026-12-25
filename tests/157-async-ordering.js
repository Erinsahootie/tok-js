// Round 157 (WPT/Node async ordering): process.nextTick
// before promise microtasks, queueMicrotask, Blob/Response
// body reads, events.once, fetch data URL, subtle digest,
// setImmediate and timers.
const events = require("events");
const order = [];
order.push("sync");
process.nextTick(() => order.push("nextTick"));
Promise.resolve().then(() => {
  order.push("micro1");
  process.nextTick(() => order.push("nextTickInMicro"));
  return Promise.resolve();
}).then(() => order.push("micro2"));
queueMicrotask(() => order.push("qm"));
new Blob(["x"]).text().then(() => order.push("blob"));
new Response("x").text().then(() => order.push("response"));
const emitter = new events.EventEmitter();
events.once(emitter, "ready").then(() => order.push("once"));
emitter.emit("ready");
fetch("data:text/plain,hi").then((response) => response.text())
  .then(() => order.push("fetchdata"));
crypto.subtle.digest("SHA-256", new TextEncoder().encode("x"))
  .then(() => order.push("digest"));
setImmediate(() => order.push("immediate"));
setTimeout(() => {
  order.push("timeout");
  console.log("order", JSON.stringify(order.join(",")));
}, 20);
