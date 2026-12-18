// Timers + microtask ordering (WinterTC core)
console.log("sync1");
setTimeout(() => console.log("timer-0"), 0);
setTimeout((a, b) => console.log("timer-args", a + b), 1, 19, 23);
const cancelled = setTimeout(() => console.log("never"), 1);
clearTimeout(cancelled);
let ticks = 0;
const iv = setInterval(() => {
  ticks++;
  if (ticks === 3) {
    clearInterval(iv);
    console.log("interval-done", ticks);
  }
}, 2);
Promise.resolve().then(() => console.log("micro-promise"));
queueMicrotask(() => console.log("micro-qm"));
setTimeout(() => {
  console.log("timer-nested-outer");
  queueMicrotask(() => console.log("micro-in-timer"));
  setTimeout(() => console.log("timer-nested-inner"), 0);
}, 25);
console.log("sync2");
