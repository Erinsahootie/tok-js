// await using: asyncDispose preference, sync fallback awaited,
// null no-microtask, mixed scopes, aggregation.
function ar(n, fail) {
  return { async [Symbol.asyncDispose]() {
    console.log("ad", n);
    await null;
    console.log("ad-done", n);
    if (fail) throw new Error(fail);
  } };
}
function sr(n) { return { [Symbol.dispose]() { console.log("d", n); } }; }
(async function () {
  {
    await using a = ar("a"), b = ar("b");
    console.log("body");
  }
  console.log("after");
  // asyncDispose preferred over dispose
  {
    await using x = {
      [Symbol.dispose]() { console.log("sync-not-called"); },
      async [Symbol.asyncDispose]() { console.log("async-called"); },
    };
  }
  // asyncDispose null/undefined falls back to dispose, result awaited
  {
    await using x = {
      [Symbol.asyncDispose]: null,
      [Symbol.dispose]() {
        console.log("fallback-start");
        return Promise.resolve().then(() => console.log("fallback-done"));
      },
    };
    console.log("fallback-body");
  }
  console.log("fallback-after");
  // non-callable asyncDispose / missing both
  for (const v of [{ [Symbol.asyncDispose]: 5 }, {},
                   { [Symbol.asyncDispose]: null }]) {
    try { await using x = v; } catch (e) { console.log(e.name, e.message); }
  }
  // await using null still yields a microtask at block exit
  Promise.resolve().then(() => console.log("micro"));
  { await using x = null; }
  console.log("sync-after-null");
  await null;
  // mixed using / await using dispose in reverse, sync one not awaited
  {
    await using a = ar("mix-a");
    using b = { [Symbol.dispose]() {
      console.log("d mix-b");
      return Promise.resolve().then(() => console.log("mix-b-late"));
    } };
    await using c = ar("mix-c");
    console.log("mix-body");
  }
  console.log("mix-after");
  await null; await null;
  // body throw aggregates with async disposal errors
  try {
    await using a = ar("agg-a", "da"), b = ar("agg-b", "db");
    throw new Error("body");
  } catch (e) {
    console.log(e.name, e.error.message, e.suppressed.error.message,
      e.suppressed.suppressed.message);
  }
  // return from async function awaits disposal first
  async function f() { await using x = ar("ret"); return 7; }
  console.log("ret", await f());
  // break out of loop body block
  for (let i = 0; i < 2; i++) {
    await using x = ar("loop" + i);
    if (i === 0) continue;
    break;
  }
  console.log("loopdone");
  // await using() is an awaited call, not a declaration
  let using = async () => "called";
  console.log(await using());
  console.log("end");
})();
