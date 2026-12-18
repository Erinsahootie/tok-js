const target = new EventTarget();
target.addEventListener("x", () => { throw new Error("listener-boom"); });
console.log("dispatch", target.dispatchEvent(new Event("x")));
console.log("after");
