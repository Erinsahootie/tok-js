// using in for heads: classic, for-of, for-await.
// (Node's ERM flag double-disposes some classic-for shapes and
// segfaults on await-using classic-for; those shapes are not
// asserted here -- tok-js follows the spec, dispose once.)
function r(n, fail) {
  return { [Symbol.dispose]() {
    console.log("d", n);
    if (fail) throw new Error(fail);
  } };
}
function ar(n) {
  return { async [Symbol.asyncDispose]() { console.log("ad", n); } };
}
// classic for: normal, break, throw, return
for (using x = r("c-normal"); false;) { console.log("unreached"); }
for (using x = r("c-break"); true;) { break; }
try { for (using x = r("c-throw"); true;) { throw new Error("t"); } }
catch (e) { console.log("caught", e.message); }
function cf() { for (using x = r("c-ret"); true;) { return 7; } }
console.log("cret", cf());
// classic for body runs, update runs, dispose once at end
let ci = 0;
for (using x = r("c-loop"); ci < 2; ci++) { console.log("cbody", ci); }
// for-of: per-iteration disposal, continue, break, throw
for (using x of [r("o1"), r("o2"), r("o3")]) { console.log("obody"); }
for (using x of [r("oc1"), r("oc2")]) { continue; }
for (using x of [r("ob1"), r("ob2")]) { break; }
try { for (using x of [r("ot1")]) { throw new Error("ot"); } }
catch (e) { console.log("ocaught", e.message); }
// for-of: disposal before iterator close; registration throw closes
function tracked(name, items) {
  let i = 0;
  return { [Symbol.iterator]() { return {
    next() { return i < items.length
      ? { value: items[i++], done: false } : { done: true }; },
    return() { console.log("close", name); return { done: true }; },
  }; } };
}
for (using x of tracked("t1", [r("t1a"), r("t1b")])) { break; }
try { for (using x of tracked("t2", [5])) { console.log("unreached2"); } }
catch (e) { console.log("regthrow", e.name, e.message); }
try { for (using x of tracked("t3", [r("t3a", "dfail")])) { continue; } }
catch (e) { console.log("contthrow", e.message); }
try { for (using x of tracked("t4", [r("t4a", "dfail2")])) { break; } }
catch (e) { console.log("breakthrow", e.message); }
// per-iteration bindings for closures
const fns = [];
for (using x of [{ v: 1, [Symbol.dispose]() {} },
                 { v: 2, [Symbol.dispose]() {} }]) {
  fns.push(() => x.v);
}
console.log("closures", fns[0](), fns[1]());
// `using` as ordinary for-of / for-in target identifier
let using;
for (using of [10, 20]) { console.log("target", using); }
for (using in { a: 1 }) { console.log("target-in", using); }
(async function () {
  // await using in for-of
  for (await using x of [ar("ao1"), ar("ao2")]) { console.log("aobody"); }
  for (await using x of [ar("aob1"), ar("aob2")]) { break; }
  // for await with using (sync dispose) and await using
  async function* gen() { yield r("fa1"); yield r("fa2"); }
  for await (using x of gen()) { console.log("fabody"); }
  async function* agen() { yield ar("faa1"); yield ar("faa2"); }
  for await (await using x of agen()) { console.log("faabody"); }
  for await (await using x of agen()) { break; }
  // binding named `of` via await using in for-of head
  for (await using of of [ar("of-of")]) { console.log("of-of", typeof of); }
  console.log("end");
})();
