// Node timer callback receivers: setTimeout/setInterval
// callbacks run with the Timeout handle as `this`,
// setImmediate with the Immediate handle. Callback
// argument wording, handle valueOf/toPrimitive shape,
// refresh-after-fire. Event-loop ordering between
// immediates/timers/nextTick and Timeout internal-field
// inspect are separate known limits.
function t(label, fn) {
  try { console.log(label, JSON.stringify(fn())); }
  catch (e) { console.log(label, e.name + ": " + e.message); }
}
t("setTimeout no cb", () => setTimeout());
t("setTimeout string cb", () => setTimeout("x", 0));
t("setTimeout obj cb", () => setTimeout({}, 0));
t("setInterval null cb", () => setInterval(null, 0));
t("setImmediate string cb", () => setImmediate("x"));
const h = setTimeout(() => {}, 10000);
console.log("handle", typeof h, h.constructor.name,
            h.valueOf() === h, +h > 0,
            String(h) === String(+h),
            Object.prototype.toString.call(h),
            Object.getOwnPropertyNames(Object.getPrototypeOf(h)));
console.log("ref/unref", h.hasRef(), h.unref() === h, h.hasRef(),
            h.ref() === h, h.hasRef());
clearTimeout(h);
let to;
to = setTimeout(function () {
  console.log("timeout this", this === to, this.constructor.name);
  let iv;
  iv = setInterval(function () {
    console.log("interval this", this === iv);
    clearInterval(iv);
    let im;
    im = setImmediate(function () {
      console.log("immediate this", this === im,
                  this.constructor.name);
      let n = 0;
      const hr = setTimeout(function () {
        n++;
        console.log("refresh fired", n, this === hr);
        if (n === 1) hr.refresh();
      }, 1);
      const hc = setTimeout(() => console.log("never"), 1);
      clearTimeout(hc);
      hc.refresh();
    });
  }, 1);
}, 1);
setTimeout(function () {
  "use strict";
  console.log("strict timeout this", this.constructor.name);
}, 1);
