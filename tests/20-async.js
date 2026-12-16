// B7: async functions, await, async generators, for-await.
// Exact microtask ordering vs Node is the point of this file.
async function a1() { console.log("a1s"); await 1; console.log("a1a");
  await Promise.resolve(2); console.log("a1b"); return 3; }
async function a2() { console.log("a2s"); let v = await a1();
  console.log("a2v", v); return v + 1; }
console.log("start");
a2().then(v => console.log("a2then", v));
Promise.resolve().then(() => console.log("micro1"))
  .then(() => console.log("micro2"));
console.log("sync-end");
// rejection throws at await; thenable assimilation; try/catch
async function r() {
  try { await Promise.reject(new Error("boom")); }
  catch (e) { console.log("caught", e.message); }
  try { await { then(res, rej) { console.log("thenable-then"); rej("tr"); } }; }
  catch (e) { console.log("caught2", e); }
  let v = await { then(res) { res(9); } };
  console.log("thenable-val", v);
  return "rok";
}
r().then(v => console.log(v));
// closures, this, arguments, loops, finally across await
let counter = 0;
const obj = { n: 10, async m(x) { let s = 0;
  for (let i = 0; i < 3; i++) { s += await Promise.resolve(i + x); counter++; }
  try { await 1; return s + this.n + arguments.length; }
  finally { console.log("mfin", counter); } } };
obj.m(100).then(v => console.log("m", v));
const arrow = async (x) => { let y = await x; return y * 2; };
arrow(21).then(v => console.log("arrow", v));
const arrow1 = async x => await x + 1;
arrow1(1).then(v => console.log("arrow1", v));
// throw settles rejected; param-default throw rejects, body not run
async function t() { await 1; throw "terr"; }
t().catch(e => console.log("tcatch", e));
async function pd(x = (() => { throw "pd"; })()) { console.log("pd-body"); return x; }
pd().catch(e => console.log("pd", e));
// return of promise/thenable is assimilated
async function rp() { await 1; return Promise.resolve(31); }
rp().then(v => console.log("rp", v));
// class async methods, static, async generator method
class C { constructor() { this.n = 5; }
  async am() { return await this.n; }
  static async sm() { return await 7; }
  async *agm() { yield await 9; yield 10; } }
(async () => { let c = new C();
  console.log("class", await c.am(), await C.sm());
  for await (let v of c.agm()) console.log("agm", v); })();
// bound / call
async function bf(x) { return await x + this.k; }
bf.call({ k: 1 }, 10).then(v => console.log("call", v));
bf.bind({ k: 2 })(20).then(v => console.log("bind", v));
// destructuring default + class heritage across await
class Base {}
async function ad() { let [a = await 55] = [];
  class K extends (await Base) {} return [a, K.prototype instanceof Base]; }
ad().then(v => console.log("ad", v));
// tags / prototype / new
async function af() {}
console.log(Object.prototype.toString.call(af), af.prototype, af.name);
try { new af(); } catch (e) { console.log("new-async", e.name); }
// async generators: queueing, yield-value await, return/throw
async function* ag() { yield 1; await 1; yield 2; return 3; }
(async () => { let it = ag();
  let p1 = it.next(), p2 = it.next(), p3 = it.next(), p4 = it.next();
  p1.then(v => console.log("p1", v)); p2.then(v => console.log("p2", v));
  console.log("p34", await p3, await p4);
  console.log("ret-before", await ag().return(Promise.resolve(9)));
  let it3 = ag(); await it3.next();
  console.log("ret-mid", await it3.return(Promise.resolve(8)));
  try { await ag().throw("pre"); } catch (e) { console.log("throw-pre", e); }
  async function* ag2() { try { yield 1; }
    finally { console.log("ag2fin"); yield 2; console.log("ag2fin2"); } }
  let i5 = ag2(); console.log(await i5.next());
  console.log(await i5.return(50)); console.log(await i5.next());
  async function* ag3() { yield Promise.reject("yr"); }
  try { await ag3().next(); } catch (e) { console.log("yield-rej", e); }
  async function* ag4() { let x = yield 1; console.log("ag4x", x);
    let y = yield 2; console.log("ag4y", y); }
  let i6 = ag4(); console.log(await i6.next("ignored"));
  console.log(await i6.next(10)); console.log(await i6.next(20));
  // queued return while body is awaiting
  async function* ag5() { console.log("ag5s"); await Promise.resolve();
    console.log("ag5a"); yield 1; console.log("ag5b"); }
  let i7 = ag5(); let q1 = i7.next(); let q2 = i7.return(66);
  q1.then(v => console.log("q1", v)); q2.then(v => console.log("q2", v));
  await q2;
  // yield* async + sync delegation
  async function* ag6() { yield* ag(); yield* [10, Promise.resolve(11)]; return 12; }
  for await (let v of ag6()) console.log("ag6", v);
  console.log("ag-done");
})();
// for-await: sync iterable of promises, custom async iterable,
// close on break/return/throw, next rejection does not close,
// quiet close, close-result validation, no-return-method tick count
(async () => {
  for await (let v of [1, Promise.resolve(2), 3]) console.log("fa", v);
  let closed = [];
  let src = { [Symbol.asyncIterator]() { let i = 0; return {
    async next() { return { value: i++, done: i > 3 }; },
    async return(v) { closed.push("ret"); return { value: v, done: true }; } }; } };
  for await (let v of src) { console.log("src", v); if (v == 1) break; }
  console.log("closed", closed);
  async function faRet() { for await (let v of src) { return "early"; } }
  console.log(await faRet(), closed);
  try { for await (let v of src) { throw "body"; } }
  catch (e) { console.log("fa-throw", e, closed); }
  let src2 = { [Symbol.asyncIterator]() { return {
    async next() { throw "nx"; },
    async return() { closed.push("src2ret"); return { done: true }; } }; } };
  try { for await (let v of src2) {} }
  catch (e) { console.log("fa-nextrej", e, closed); }
  let src3 = { [Symbol.asyncIterator]() { return {
    async next() { return { value: 1, done: false }; },
    async return() { throw "closeerr"; } }; } };
  try { for await (let v of src3) { throw "bodyerr"; } }
  catch (e) { console.log("quiet", e); }
  try { for await (let v of src3) { break; } }
  catch (e) { console.log("break-close-rej", e); }
  let src4 = { [Symbol.asyncIterator]() { return {
    async next() { return { value: 1, done: false }; },
    async return() { return 42; } }; } };
  try { for await (let v of src4) { break; } }
  catch (e) { console.log("close-nonobj", e.name, e.message); }
  let src5 = { [Symbol.asyncIterator]() { let i = 0; return {
    async next() { return { value: i++, done: false }; } }; } };
  let bp = (async () => { for await (let v of src5) { break; }
    console.log("after-break"); })();
  Promise.resolve().then(() => console.log("bmicro1"))
    .then(() => console.log("bmicro2"));
  await bp;
  console.log("fa-done");
})();
console.log("end-sync");
