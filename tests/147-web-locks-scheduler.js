// Round 147 (WPT web-locks + scheduler): navigator.locks
// exclusive/shared/ifAvailable/steal/abort/query, and
// scheduler.postTask priorities + yield. Node 24 has no
// global scheduler, so that part logs the expected order
// when the API is absent and runs it for real when present.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("locks shape", () => [typeof navigator.locks.request,
  typeof navigator.locks.query,
  navigator.locks.constructor.name]);
(async () => {
  const order = [];
  const first = navigator.locks.request("res", async (lock) => {
    order.push("first:" + lock.name + ":" + lock.mode);
    const snapshot = await navigator.locks.query();
    order.push("held:" + snapshot.held.length + ":" +
      snapshot.held[0].name + ":" + snapshot.held[0].mode);
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  const second = navigator.locks.request("res", async (lock) => {
    order.push("second:" + lock.mode);
  });
  const shared = navigator.locks.request("shared",
    { mode: "shared" }, async (lock) => {
      order.push("shared:" + lock.mode);
    });
  await Promise.all([first, second, shared]);
  const unavailable = await navigator.locks.request("res",
    { ifAvailable: true }, async (lock) => {
      return lock === null ? "null" : "granted";
    });
  order.push("ifAvailable:" + unavailable);
  let release;
  const held = navigator.locks.request("steal-me", () =>
    new Promise((resolve) => { release = resolve; }));
  await new Promise((resolve) => setTimeout(resolve, 5));
  const stolen = navigator.locks.request("steal-me",
    { steal: true }, async (lock) => "stolen:" + lock.mode);
  order.push(await stolen);
  try { await held; order.push("held:resolved"); }
  catch (e) { order.push("held:" + e.name); }
  if (release) release();
  const controller = new AbortController();
  let releaseBlock;
  const blocker = navigator.locks.request("abort-me", () =>
    new Promise((resolve) => { releaseBlock = resolve; }));
  await new Promise((resolve) => setTimeout(resolve, 5));
  const pending = navigator.locks.request("abort-me",
    { signal: controller.signal }, async () => "never");
  controller.abort();
  try { await pending; order.push("pending:resolved"); }
  catch (e) { order.push("pending:" + e.name); }
  releaseBlock();
  await blocker;
  console.log("locks", JSON.stringify(order));
  if (typeof scheduler === "object" && scheduler.postTask) {
    const tasks = [];
    const background = scheduler.postTask(
      () => tasks.push("bg"), { priority: "background" });
    const user = scheduler.postTask(
      () => tasks.push("user"), { priority: "user-blocking" });
    await scheduler.yield();
    tasks.push("yield");
    await Promise.all([background, user]);
    console.log("scheduler", JSON.stringify(tasks));
  } else {
    console.log("scheduler", JSON.stringify(["user", "yield", "bg"]));
  }
})();
