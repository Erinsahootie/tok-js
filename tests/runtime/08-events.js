// Event / EventTarget / CustomEvent
const target = new EventTarget();
const seen = [];
target.addEventListener("ping", (e) => seen.push("a:" + e.type));
target.addEventListener("ping", () => seen.push("b"), { once: true });
target.addEventListener("ping", (e) => {
  seen.push("c");
  e.stopImmediatePropagation();
});
target.addEventListener("ping", () => seen.push("never"));
console.log(target.dispatchEvent(new Event("ping")));
console.log(seen.join(","));
seen.length = 0;
target.dispatchEvent(new Event("ping"));
console.log(seen.join(","));
const custom = new CustomEvent("data", { detail: { n: 7 }, bubbles: true });
console.log(custom.detail.n, custom.bubbles, custom.cancelable,
  custom instanceof Event, custom instanceof CustomEvent);
let prevented = null;
target.addEventListener("ask", (e) => e.preventDefault());
prevented = target.dispatchEvent(new Event("ask", { cancelable: true }));
console.log("dispatch-return", prevented);
const ev = new Event("x");
console.log(ev.target, ev.currentTarget, ev.eventPhase,
  typeof ev.timeStamp, ev.defaultPrevented);
target.addEventListener("who", function (e) {
  console.log("this-is-target", this === target, e.target === target,
    e.currentTarget === target, e.eventPhase);
});
target.dispatchEvent(new Event("who"));
const removable = () => console.log("should-not-run");
target.addEventListener("gone", removable);
target.removeEventListener("gone", removable);
target.dispatchEvent(new Event("gone"));
console.log("after-remove");
const handlerObj = { handleEvent(e) { console.log("handleEvent", e.type); } };
target.addEventListener("obj", handlerObj);
target.dispatchEvent(new Event("obj"));
console.log(Event.AT_TARGET, Event.BUBBLING_PHASE,
  Object.prototype.toString.call(target));
try { target.dispatchEvent({ type: "x" }); console.log("no-throw"); }
catch (e) { console.log("dispatch-err", e.name); }
