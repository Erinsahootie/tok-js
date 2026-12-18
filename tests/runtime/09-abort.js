// AbortController / AbortSignal
const controller = new AbortController();
console.log(controller.signal.aborted, controller.signal.reason);
controller.signal.addEventListener("abort", () =>
  console.log("abort-event", controller.signal.aborted));
controller.abort();
console.log(controller.signal.aborted, controller.signal.reason.name,
  controller.signal.reason instanceof DOMException);
try { controller.signal.throwIfAborted(); console.log("no-throw"); }
catch (e) { console.log("throwIfAborted", e.name); }
const custom = new AbortController();
custom.abort(new Error("custom-reason"));
console.log(custom.signal.reason.message);
console.log(AbortSignal.abort().aborted,
  AbortSignal.abort("why").reason);
const anySignal = AbortSignal.any([new AbortController().signal,
  AbortSignal.abort("already")]);
console.log(anySignal.aborted, anySignal.reason);
async function main() {
  const timed = AbortSignal.timeout(5);
  console.log("timeout-pending", timed.aborted);
  await new Promise((resolve) =>
    timed.addEventListener("abort", resolve, { once: true }));
  console.log("timeout-fired", timed.aborted, timed.reason.name);
  const c2 = new AbortController();
  const any2 = AbortSignal.any([c2.signal]);
  c2.abort("later");
  console.log("any-later", any2.aborted, any2.reason);
  console.log(controller.signal instanceof AbortSignal,
    Object.prototype.toString.call(controller.signal));
}
main();
