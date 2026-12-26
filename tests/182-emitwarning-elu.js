// Round 182 (Node process/perf): emitWarning default name
// Warning, type/code honoured, event on next tick;
// performance.eventLoopUtilization shape.
const { performance } = require("node:perf_hooks");
process.on("warning", w =>
  console.log("warn event", w.name, w.message, w.code));
process.emitWarning("hello");
process.emitWarning("coded", { type: "CustomWarning", code: "X1" });
console.log("sync done");
const elu = performance.eventLoopUtilization();
console.log("elu", typeof performance.eventLoopUtilization,
  typeof elu.idle, typeof elu.active, typeof elu.utilization);
console.log("global elu",
  typeof globalThis.performance.eventLoopUtilization);
