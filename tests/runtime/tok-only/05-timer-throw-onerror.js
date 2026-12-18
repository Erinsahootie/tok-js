// Timer throw surfaces via onerror; preventDefault keeps loop alive
globalThis.onerror = (e) => {
  console.log("onerror", e.message);
  e.preventDefault();
};
setTimeout(() => { throw new Error("timer-boom"); }, 1);
setTimeout(() => console.log("still alive"), 5);
console.log("sync");
