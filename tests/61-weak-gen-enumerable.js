// WeakMap/WeakSet/Generator/AsyncGenerator/Iterator prototype
// methods non-enumerable (Test262 descriptor checks).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
t("weakmap keys", () => Object.keys(WeakMap.prototype));
t("weakset keys", () => Object.keys(WeakSet.prototype));
function* g() { yield 1; yield 2; }
async function* ag() { yield 1; }
t("gen keys", () => Object.keys(Object.getPrototypeOf(g.prototype)));
t("asyncgen keys", () => Object.keys(Object.getPrototypeOf(ag.prototype)));
t("gen works", () => { let it = g(); return [it.next().value, it.next().value, it.next().done]; });
t("weakmap works", () => { let k = {}; let m = new WeakMap(); m.set(k, 7); return [m.get(k), m.has(k), m.delete(k), m.has(k)]; });
t("weakset works", () => { let k = {}; let s = new WeakSet(); s.add(k); return [s.has(k), s.delete(k), s.has(k)]; });
for (let [proto, k] of [[WeakMap.prototype, "get"], [WeakSet.prototype, "add"]]) {
  let d = Object.getOwnPropertyDescriptor(proto, k);
  console.log("desc", k, typeof d.value, d.writable, d.enumerable, d.configurable);
}
t("forin weakmap proto", () => { let seen = []; for (let k in WeakMap.prototype) seen.push(k); return seen; });
console.log("done");
