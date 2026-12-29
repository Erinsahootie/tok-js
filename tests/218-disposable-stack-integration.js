// DisposableStack / AsyncDisposableStack with using declarations:
// stack disposed at block exit, use() error messages, shape.
function r(n) { return { [Symbol.dispose]() { console.log("d", n); } }; }
{
  using s = new DisposableStack();
  s.defer(() => console.log("defer1"));
  s.use(r("used"));
  s.adopt(42, v => console.log("adopt", v));
  console.log("stackbody", s.disposed);
}
console.log("afterstack");
{
  using s = new DisposableStack();
  s.defer(() => console.log("moved-defer"));
  const s2 = s.move();
  console.log("moved", s.disposed, s2.disposed);
  s2.dispose();
  console.log("moved-done", s2.disposed);
}
// use() error messages match using declarations
for (const v of [5, {}, { [Symbol.dispose]: null }]) {
  try { new DisposableStack().use(v); }
  catch (e) { console.log(e.name, e.message); }
}
console.log("nulluse", new DisposableStack().use(null));
// prototype shape / order
console.log(Object.getOwnPropertyNames(DisposableStack.prototype).join(","));
console.log(Object.getOwnPropertyNames(AsyncDisposableStack.prototype).join(","));
console.log(typeof DisposableStack.prototype[Symbol.dispose],
  typeof AsyncDisposableStack.prototype[Symbol.asyncDispose]);
(async function () {
  {
    await using s = new AsyncDisposableStack();
    s.defer(async () => { await null; console.log("adefer"); });
    s.use({ async [Symbol.asyncDispose]() { console.log("aused"); } });
    console.log("astackbody");
  }
  console.log("aafterstack");
  // async use(): fallback to dispose, error messages
  const s = new AsyncDisposableStack();
  s.use({ [Symbol.asyncDispose]: null,
          [Symbol.dispose]() { console.log("afallback"); } });
  await s.disposeAsync();
  for (const v of [5, {}, { [Symbol.asyncDispose]: 5 }]) {
    try { new AsyncDisposableStack().use(v); }
    catch (e) { console.log(e.name, e.message); }
  }
  // empty disposeAsync resolves without extra microtask delay
  const e = new AsyncDisposableStack();
  e.disposeAsync().then(() => console.log("empty-then"));
  await null;
  console.log("after-await-null");
  console.log("end");
})();
