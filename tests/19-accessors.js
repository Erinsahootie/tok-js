// B6: getters/setters, descriptors, freeze/seal/preventExtensions.
const o = { _x: 1, get x() { return this._x; },
            set x(v) { this._x = v * 2; } };
console.log(o.x); o.x = 10; console.log(o.x, o._x, o);
const computed = { ["a" + "b"]: 1, get ["c"]() { return 3; },
                   set ["c"](v) { this._c = v; } };
console.log(computed.ab, computed.c);
computed.c = 9; console.log(computed._c);
const sym = Symbol("acc");
const so = { get [sym]() { return "symget"; } };
console.log(so[sym]);
// getter-only / setter-only (sloppy assignment silently fails)
const go = { get v() { return 5; } };
go.v = 9; console.log(go.v);
const so2 = { set v(x) { this._v = x; } };
console.log(so2.v); so2.v = 3; console.log(so2._v);
// inheritance + this binding
const proto = { get val() { return this._val + "!"; },
                set val(v) { this._val = v; } };
const child = Object.create(proto);
child.val = "hi";
console.log(child.val, child.hasOwnProperty("val"),
            child.hasOwnProperty("_val"));
// class accessors, instance + static, non-enumerable methods
class Counter {
  constructor() { this._n = 0; }
  get n() { return this._n; }
  set n(v) { this._n = v; }
  inc() { this._n++; return this._n; }
  static get kind() { return "counter"; }
  static make() { return new Counter(); }
}
const c = Counter.make();
console.log(c.n, c.inc(), c.inc());
c.n = 100; console.log(c.n, Counter.kind);
console.log(Object.keys(Counter.prototype),
            Object.getOwnPropertyNames(Counter.prototype).sort().join(","));
// defineProperty data defaults + descriptor readback
const d = {};
Object.defineProperty(d, "x", { value: 1 });
console.log(d.x, Object.getOwnPropertyDescriptor(d, "x"));
d.x = 2; console.log(d.x, Object.keys(d), delete d.x, d.x);
Object.defineProperty(d, "y", { value: 2, writable: true,
                                enumerable: true, configurable: true });
d.y = 3; console.log(d.y, Object.keys(d));
Object.defineProperty(d, sym, { value: "sv", enumerable: true });
console.log(d[sym], Object.getOwnPropertySymbols(d).length,
            Object.getOwnPropertyDescriptor(d, sym).enumerable);
// defineProperty accessor + partial redefine
let backing = 1;
Object.defineProperty(d, "acc", {
  get() { return backing; }, set(v) { backing = v; },
  enumerable: true, configurable: true });
console.log(d.acc); d.acc = 42; console.log(backing, d.acc);
Object.defineProperty(d, "acc", { get() { return backing * 10; } });
console.log(d.acc); d.acc = 5; console.log(backing, d.acc);
console.log(Object.getOwnPropertyDescriptor(d, "acc").enumerable,
            typeof Object.getOwnPropertyDescriptor(d, "acc").set);
// invalid descriptors
try { Object.defineProperty(d, "bad", { value: 1, get() { return 1; } }); }
catch (e) { console.log(e.name, e.message); }
try { Object.defineProperty(d, "bad2", { get: 42 }); }
catch (e) { console.log(e.name, e.message); }
try { Object.defineProperty(42, "x", { value: 1 }); }
catch (e) { console.log(e.name, e.message); }
// non-configurable restrictions
const nc = {};
Object.defineProperty(nc, "x", { value: 1, writable: false });
try { Object.defineProperty(nc, "x", { value: 2 }); }
catch (e) { console.log(e.name, e.message); }
Object.defineProperty(nc, "x", { value: 1 });
console.log("same value ok", nc.x);
try { Object.defineProperty(nc, "x", { enumerable: true }); }
catch (e) { console.log(e.name, e.message); }
try { Object.defineProperty(nc, "x", { get() { return 1; } }); }
catch (e) { console.log(e.name, e.message); }
// defineProperties / getOwnPropertyDescriptors / create with props
const dp = Object.defineProperties({}, {
  a: { value: 1, enumerable: true },
  b: { get() { return 2; }, enumerable: true },
});
console.log(dp.a, dp.b, Object.keys(dp));
const descs = Object.getOwnPropertyDescriptors(dp);
console.log(descs.a.value, typeof descs.b.get, descs.a.writable);
const created = Object.create({ inherited: 1 },
  { own: { value: 2, enumerable: true } });
console.log(created.inherited, created.own, Object.keys(created));
// array / function / string descriptors
console.log(Object.getOwnPropertyDescriptor([1, 2], "length"));
console.log(Object.getOwnPropertyDescriptor([1, 2], "0"));
function foo(a, b) { return a + b; }
const nameDesc = Object.getOwnPropertyDescriptor(foo, "name");
console.log(nameDesc.value, nameDesc.writable, nameDesc.enumerable,
            nameDesc.configurable,
            Object.getOwnPropertyDescriptor(foo, "length").value,
            Object.getOwnPropertyDescriptor(foo, "prototype").writable);
console.log(Object.getOwnPropertyDescriptor("ab", "0"),
            Object.getOwnPropertyDescriptor("ab", "length"));
console.log(Object.getOwnPropertyNames([1, 2]),
            Object.getOwnPropertyNames("ab"));
// enumeration honours enumerable + getters
const en = { vis: 1, get gv() { return 2; } };
Object.defineProperty(en, "hidden", { value: 3 });
console.log(Object.keys(en), Object.values(en), Object.entries(en));
let forin = [];
for (const k in en) forin.push(k);
console.log(forin.join(","));
console.log(JSON.stringify(en), JSON.stringify({ ...en }));
const assignTarget = { set x(v) { this._x = v; } };
Object.assign(assignTarget, { x: 7, get y() { return 8; } });
console.log(assignTarget._x, assignTarget.y);
// freeze / seal / preventExtensions
const f = Object.freeze({ a: 1, nested: { b: 2 } });
f.a = 9; f.c = 3; delete f.a;
console.log(f, Object.isFrozen(f), Object.isSealed(f),
            Object.isExtensible(f));
f.nested.b = 5; console.log(f.nested.b);
try { Object.defineProperty(f, "z", { value: 1 }); }
catch (e) { console.log(e.name, e.message); }
const sealed = Object.seal({ a: 1 });
sealed.a = 2; sealed.b = 3; delete sealed.a;
console.log(sealed, Object.isSealed(sealed), Object.isFrozen(sealed));
const prev = Object.preventExtensions({ a: 1 });
prev.a = 2; prev.b = 3; delete prev.a;
console.log(prev, Object.isExtensible(prev), Object.isSealed(prev));
console.log(Object.isFrozen(42), Object.isSealed("x"),
            Object.isExtensible(42), Object.freeze(42));
const fa = Object.freeze([1, 2]);
fa[0] = 9; fa.push;
try { fa.push(3); } catch (e) { console.log(e.name, e.message); }
console.log(fa, Object.isFrozen(fa));
// frozen accessor still callable
const fac = Object.freeze({ _v: 1, get v() { return this._v; } });
console.log(fac.v);
// __proto__ literal + assignment
const pp = { __proto__: { greet() { return "hi"; } } };
console.log(pp.greet(), Object.keys(pp),
            Object.getPrototypeOf(pp).greet === pp.greet);
const pp2 = {};
pp2.__proto__ = { x: 5 };
console.log(pp2.x, Object.keys(pp2));
console.log(Object.getOwnPropertyDescriptor(Object.prototype, "__proto__")
              .enumerable);
// IC/JIT correctness: hot load then redefine as getter
const hot = { v: 1 };
let hsum = 0;
for (let i = 0; i < 5000; i++) hsum += hot.v;
Object.defineProperty(hot, "v", { get() { return 100; },
                                  configurable: true });
for (let i = 0; i < 3; i++) hsum += hot.v;
console.log("hot load", hsum);
const hm = { m() { return 1; } };
let msum = 0;
for (let i = 0; i < 5000; i++) msum += hm.m();
Object.defineProperty(hm, "m", { get() { return () => 50; },
                                 configurable: true });
msum += hm.m();
console.log("hot method", msum);
// prototype setter defined after add-property site warmed
const base = {};
function addProp(obj) { obj.added = 1; }
for (let i = 0; i < 100; i++) addProp(Object.create(base));
let setterCalls = 0;
Object.defineProperty(base, "added", {
  set(v) { setterCalls++; this._added = v; }, configurable: true });
const derived = Object.create(base);
addProp(derived);
console.log("proto setter", setterCalls, derived._added,
            derived.hasOwnProperty("added"));
// non-writable prototype data blocks derived assignment
const nwBase = {};
Object.defineProperty(nwBase, "ro", { value: 1, writable: false });
const nwChild = Object.create(nwBase);
nwChild.ro = 2;
console.log("non-writable proto", nwChild.ro,
            nwChild.hasOwnProperty("ro"));
// JSON toJSON + getter
console.log(JSON.stringify({ x: 1, toJSON() { return { y: 2 }; } }));
console.log(JSON.stringify({ get x() { return 3; } }));
// GC pressure with accessor pairs
let keep = [];
for (let i = 0; i < 2000; i++) {
  keep.push({ _v: i, get v() { return this._v; } });
}
let gsum = 0;
for (const e of keep) gsum += e.v;
console.log("gc accessors", gsum);
