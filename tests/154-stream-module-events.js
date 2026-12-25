// Round 154 (Node stream/module/events): callable stream
// and module exports, events.captureRejections/on.
const stream = require("stream");
const moduleModule = require("module");
const events = require("events");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("stream callable", () => [typeof stream, stream.name,
  typeof stream.Readable, typeof stream.Writable,
  typeof stream.pipeline, stream.Stream === stream]);
t("module callable", () => [typeof moduleModule, moduleModule.name,
  typeof moduleModule.createRequire,
  moduleModule.isBuiltin("fs"), moduleModule.isBuiltin("node:fs"),
  moduleModule.isBuiltin("not-a-builtin"),
  moduleModule.builtinModules.includes("fs")]);
t("events shape", () => [typeof events.captureRejections,
  events.captureRejections, typeof events.on, typeof events.once,
  Object.keys(events).sort()]);
(async () => {
  const emitter = new events.EventEmitter();
  const iterator = events.on(emitter, "data");
  emitter.emit("data", 1, 2);
  emitter.emit("data", 3);
  const first = await iterator.next();
  const second = await iterator.next();
  await iterator.return();
  console.log("events.on", JSON.stringify(
    [first.value, first.done, second.value, second.done]));
  const failing = new events.EventEmitter();
  const failIterator = events.on(failing, "data");
  const pending = failIterator.next();
  failing.emit("error", new Error("boom"));
  try { await pending; console.log("events.on error", JSON.stringify("ok")); }
  catch (e) {
    console.log("events.on error", JSON.stringify(e.message));
  }
  const captured = [];
  const rejecting = new events.EventEmitter(
    { captureRejections: true });
  rejecting.captureRejections = true;
  rejecting[events.captureRejectionSymbol] =
    function (error, type) {
      captured.push(error.message + ":" + type + ":" +
        (this === rejecting));
    };
  rejecting.on("work", async () => { throw new Error("async fail"); });
  rejecting.emit("work");
  await new Promise((resolve) => setTimeout(resolve, 10));
  console.log("captureRejections", JSON.stringify(captured));
  const monitored = [];
  const emitter2 = new events.EventEmitter();
  emitter2.on(events.errorMonitor, (error) =>
    monitored.push(error.message));
  emitter2.on("error", () => {});
  emitter2.emit("error", new Error("watched"));
  console.log("errorMonitor", JSON.stringify(monitored));
})();
