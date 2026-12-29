// LockManager / Scheduler prototype members enumerable.
console.log(Object.keys(Object.getPrototypeOf(navigator.locks))
  .sort().join(","), typeof navigator.locks.request,
  typeof navigator.locks.query);
console.log(globalThis.scheduler === undefined ||
  Object.keys(Object.getPrototypeOf(scheduler)).sort()
    .join(",") === "postTask,yield");
(async function () {
  var out = await navigator.locks.request("tok-test-211",
    function () { return 42; });
  console.log(out);
  var q = await navigator.locks.query();
  console.log(Array.isArray(q.held), Array.isArray(q.pending));
})();
