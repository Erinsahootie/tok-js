// Map/Set/iterators: ordering, SameValueZero, mutation during
// iteration, spread/from/combinators, GC pressure.
const m = new Map();
console.log(m.size, m.get("x"), m.has("x"));
console.log(m.set("a", 1) === m, m.set("b", 2).set("c", 3).size);
m.set("b", 20);
console.log([...m.keys()], [...m.values()], [...m.entries()], [...m]);
console.log(m.delete("b"), m.delete("b"), m.size);
m.set("b", 22);
console.log([...m.keys()]);
m.clear();
console.log(m.size, [...m]);

const m2 = new Map([["x", 1], ["y", 2], ["x", 3]]);
console.log(m2.size, m2.get("x"), [...m2.keys()]);
console.log(new Map(null).size, new Map(undefined).size);
console.log(new Map(m2).get("y"), new Map(m2.entries()).size);
console.log(new Map([[1, "num"], ["1", "str"], [true, "bool"],
  [null, "null"], [undefined, "undef"]]).size);
const mk = new Map([[1, "num"], ["1", "str"], [true, "bool"],
  [null, "null"], [undefined, "undef"]]);
console.log(mk.get(1), mk.get("1"), mk.get(true), mk.get(null),
  mk.get(undefined), mk.get(0));
mk.set(NaN, "nan").set(-0, "zero");
console.log(mk.get(NaN), mk.has(NaN), mk.get(0), mk.get(-0));
console.log(1 / [...new Map([[-0, 1]]).keys()][0]);
const o1 = { id: 1 }, o2 = { id: 1 };
const mo = new Map([[o1, "one"], [o2, "two"]]);
console.log(mo.size, mo.get(o1), mo.get(o2), mo.get({ id: 1 }));
const fnk = function () {};
mo.set(fnk, "fn").set(mo, "self");
console.log(mo.get(fnk), mo.get(mo), mo.size);
console.log(mo.size);
console.log(new Map(), new Set());

const s = new Set([3, 1, 3, 2, 1]);
console.log(s.size, [...s], [...s.keys()], [...s.values()],
  [...s.entries()]);
console.log(new Set("aabca").size, [...new Set("aabca")]);
console.log(s.add(4) === s, s.has(4), s.delete(4), s.has(4));
s.add(NaN).add(NaN).add(-0).add(0);
console.log(s.size, s.has(NaN), [...s].length);
console.log(new Set(s).size, new Set(new Map([[1, 2]]).keys()).size);
s.clear();
console.log(s.size, [...s]);

// forEach: args, thisArg, mutation during
const mf = new Map([[1, "a"], [2, "b"]]);
mf.forEach(function (v, k, map) {
  console.log("fe", k, v, map === mf, this.tag);
}, { tag: "T" });
new Set([7, 8]).forEach((v, v2, set) => console.log("sfe", v, v2, set.size));
const mm = new Map([[1, 1], [2, 2], [3, 3]]);
mm.forEach((v, k) => {
  if (k === 1) { mm.delete(2); mm.set(4, 4); }
  console.log("mut", k);
});
console.log([...mm.keys()]);

// iterators: protocol shape, live mutation, sticky exhaustion
const mi = new Map([[1, 1], [2, 2], [3, 3]]);
const it = mi.keys();
console.log(it.next(), it.next().value);
mi.delete(3); mi.set(4, 4); mi.delete(1); mi.set(1, 1);
console.log(it.next().value, it.next().value, it.next());
mi.set(9, 9);
console.log(it.next());
const mc = new Map([[1, 1], [2, 2]]);
const ic = mc.keys();
console.log(ic.next().value);
mc.clear(); mc.set(9, 9);
console.log(ic.next(), ic.next());
console.log(mc.keys(), mc.entries(), new Set([5]).values());
for (const [k, v] of new Map([["p", 1], ["q", 2]])) console.log(k, v);
for (const v of new Set([1, 2])) console.log("sv", v);
for (const ch of "tok") console.log("ch", ch);
const arr = [10, 20, 30];
console.log([...arr.keys()], [...arr.values()], [...arr.entries()]);
console.log(arr.keys().next());
const live = [1, 2];
for (const v of live) { if (v === 1) live.push(3); console.log("live", v); }

// spread / Array.from / Promise combinators over iterables
function sum3(a, b, c) { return a + b + c; }
console.log(sum3(...new Set([1, 2, 3])));
console.log([...new Map([["a", 1]])], Array.from(new Set("xy")));
console.log(Array.from(new Map([[1, 2], [3, 4]]), e => e[0] + e[1]));
console.log(Array.from({ length: 3 }, (v, i) => i * i));
Promise.all(new Set([Promise.resolve(1), 2])).then(v => console.log("pall", v));
Promise.all(new Map([["k", Promise.resolve(3)]]).values())
  .then(v => console.log("pmap", v));

// identity / tags / own props / size accessor
console.log(m instanceof Map, s instanceof Set, m instanceof Set);
console.log(Object.prototype.toString.call(m),
  Object.prototype.toString.call(s), String(m), String(s));
console.log("size" in m, m.hasOwnProperty("size"), Object.keys(m));
m.size = 99;
console.log(m.size);
m.extra = 5;
console.log(Object.keys(m), m.extra, JSON.stringify(m));
console.log(typeof Map, Map.name, Map.length, Set.name, m.set.length,
  m.get.length, s.add.length);
console.log(Object.getPrototypeOf(m) === Map.prototype,
  m.constructor === Map);

// errors
try { Map(); } catch (e) { console.log(e.name, e.message); }
try { Set(); } catch (e) { console.log(e.name, e.message); }
try { new Map(5); } catch (e) { console.log(e.name); }
try { new Map([5]); } catch (e) { console.log(e.name, e.message); }
try { new Map("ab"); } catch (e) { console.log(e.name, e.message); }
try { for (const x of 5) console.log(x); } catch (e) { console.log(e.name); }
try { m.get.call(s); } catch (e) { console.log(e.name); }
try { s.add.call(m, 1); } catch (e) { console.log(e.name); }
try { m.forEach(5); } catch (e) { console.log(e.name); }

// GC pressure: churn maps/sets/iterators/dates, keep a few rooted
const keep = new Map();
for (let i = 0; i < 3000; i++) {
  const t = new Map([[i, { v: i }], ["k" + i, [i]]]);
  const ts = new Set([i, i + 1, "s" + i]);
  const ti = t.entries();
  ti.next();
  if (i % 500 === 0) keep.set(i, t.get(i).v + ts.size);
  t.delete(i); t.set(i, i);
}
console.log(keep.size, keep.get(0), keep.get(2500));
const churn = new Map();
for (let i = 0; i < 5000; i++) { churn.set(i % 50, i); churn.delete((i + 25) % 50); }
console.log(churn.size, [...churn.keys()].length);
const big = new Map();
for (let i = 0; i < 2000; i++) big.set(i, i * 2);
let total = 0;
for (const [k, v] of big) total += v - k;
console.log(big.size, total, big.get(1999));

// subclasses of builtin constructors + WeakMap/WeakSet
class MyMap extends Map {}
const mm2 = new MyMap([["x", 1]]);
console.log(mm2 instanceof Map, mm2 instanceof MyMap, mm2.get("x"),
  mm2.set("y", 2).size);
class MySet extends Set {}
console.log(new MySet([1, 1, 2]).size);
const wm = new WeakMap();
const wk = { id: 1 };
console.log(wm.set(wk, "v") === wm, wm.get(wk), wm.has(wk),
  wm.get({}), wm.has(5), wm.size, wm.keys);
console.log(wm.delete(wk), wm.has(wk));
console.log(new WeakMap([[wk, 7]]).get(wk), wm);
try { wm.set(5, 1); } catch (e) { console.log(e.name, e.message); }
const ws = new WeakSet([wk]);
console.log(ws.has(wk), ws.add(wk) === ws, ws.delete(wk), ws.has(wk), ws);
try { ws.add("x"); } catch (e) { console.log(e.name, e.message); }
console.log(wm instanceof WeakMap, ws instanceof WeakSet,
  Object.prototype.toString.call(wm), Object.prototype.toString.call(ws));
