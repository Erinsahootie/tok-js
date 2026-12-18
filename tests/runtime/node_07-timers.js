// timers: Timeout/Immediate objects, ref/unref, ordering
const timer = setTimeout(() => console.log("never"), 1000);
console.log("timeout", timer.constructor.name, typeof timer,
  timer.hasRef(), timer.unref() === timer, timer.hasRef(),
  timer.ref() === timer, timer.hasRef(), typeof timer.refresh);
clearTimeout(timer);
console.log("cleared", typeof timer.hasRef());
const immediate = setImmediate(() => console.log("never-imm"));
console.log("immediate", immediate.constructor.name,
  immediate.hasRef(), immediate.unref() === immediate,
  immediate.hasRef());
clearImmediate(immediate);
async function main() {
  const order = [];
  await new Promise((resolve) => {
    setTimeout(() => {
      order.push("timeout");
      setImmediate(() => {
        order.push("immediate-in-timeout");
        setTimeout(() => {
          order.push("timeout-2");
          resolve();
        }, 0);
      });
    }, 0);
    process.nextTick(() => order.push("nextTick"));
    Promise.resolve().then(() => order.push("promise"));
    console.log("sync");
  });
  console.log("order", order.join(","));
  let ticks = 0;
  await new Promise((resolve) => {
    const interval = setInterval(() => {
      ticks++;
      if (ticks === 3) {
        clearInterval(interval);
        resolve();
      }
    }, 1);
  });
  console.log("interval", ticks);
  const timers = require("node:timers");
  const timersPromises = require("node:timers/promises");
  console.log("timers-module", typeof timers.setTimeout,
    typeof timers.setImmediate);
  console.log("timers-promise", await timersPromises.setTimeout(1, "done"));
  console.log("immediate-promise", await timersPromises.setImmediate("imm"));
}
main();
