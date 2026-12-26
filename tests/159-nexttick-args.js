// Round 159 (Node process.nextTick): numeric arguments were
// corrupted (packed-double args array read as value ids).
process.nextTick((a, b) => console.log("nums", a, b), 42, 3.5);
process.nextTick((a) => console.log("one num", a), 7);
process.nextTick((a, b, c, d) =>
  console.log("mixed", a, b, c, d), 1, "x", true, null);
process.nextTick(() => console.log("no args"));
const order = [];
process.nextTick(() => order.push("tick1"));
Promise.resolve().then(() => order.push("micro"));
process.nextTick((n) => {
  order.push("tick" + n);
  console.log("order", order.join(","));
}, 2);
