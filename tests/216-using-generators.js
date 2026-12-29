// using inside generators: return()/throw() injection, yield
// inside scope, async generators with await using.
function r(n, fail) {
  return { [Symbol.dispose]() {
    console.log("d", n);
    if (fail) throw new Error(fail);
  } };
}
function ar(n) {
  return { async [Symbol.asyncDispose]() { console.log("ad", n); } };
}
// sync generator: normal completion disposes
function* g1() { using x = r("g1"); yield 1; yield 2; }
for (const v of g1()) { console.log("g1", v); }
// .return() while suspended in scope disposes, then returns value
function* g2() { using x = r("g2"); yield 1; yield 2; }
const it2 = g2();
console.log(it2.next().value);
console.log("g2ret", JSON.stringify(it2.return(9)));
// dispose throw during .return() propagates
function* g3() { using x = r("g3", "g3fail"); yield 1; }
const it3 = g3();
it3.next();
try { it3.return(9); } catch (e) { console.log("g3", e.message); }
// throw injection caught inside scope: no dispose until exit
function* g4() {
  using x = r("g4");
  try { yield 1; } catch (e) { console.log("g4caught", e.message); }
  yield 2;
}
const it4 = g4();
it4.next();
console.log("g4", it4.throw(new Error("inj")).value);
console.log("g4done", it4.next().done);
// throw injection uncaught disposes and propagates
function* g5() { using x = r("g5"); yield 1; }
const it5 = g5();
it5.next();
try { it5.throw(new Error("boom")); } catch (e) { console.log("g5", e.message); }
// nested scopes in generator
function* g6() {
  using a = r("g6a");
  { using b = r("g6b"); yield 1; }
  yield 2;
}
const it6 = g6();
console.log(it6.next().value, it6.next().value, it6.next().done);
(async function () {
  // async generator await using: normal + return()
  async function* ag1() { await using x = ar("ag1"); yield 1; yield 2; }
  for await (const v of ag1()) { console.log("ag1", v); }
  async function* ag2() { await using x = ar("ag2"); yield 1; yield 2; }
  const ait = ag2();
  console.log((await ait.next()).value);
  console.log("ag2ret", JSON.stringify(await ait.return(9)));
  // mixed using + await using in async generator, reverse order
  async function* ag3() {
    using a = r("ag3a");
    await using b = ar("ag3b");
    yield 1;
  }
  const ait3 = ag3();
  await ait3.next();
  await ait3.return();
  console.log("end");
})();
