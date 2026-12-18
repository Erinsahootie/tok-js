// WinterTC rejection events (Node fires on process, Bun lacks)
globalThis.onunhandledrejection = (e) => {
  console.log("unhandled", e.type, e.reason.message,
    e instanceof PromiseRejectionEvent);
  e.preventDefault();
  setTimeout(() => { e.promise.catch(() => console.log("late catch")); }, 5);
};
globalThis.onrejectionhandled = (e) =>
  console.log("rejectionhandled", e.type);
Promise.reject(new Error("boom"));
console.log("sync end");
