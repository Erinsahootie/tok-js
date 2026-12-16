// B5: Symbol, well-known symbols, symbol keys, iterator protocol.
const s1 = Symbol("d"), s2 = Symbol("d"), s3 = Symbol();
console.log(typeof s1, s1 === s2, String(s1), String(s3), s1.toString());
console.log(s1.description, s3.description, Symbol(undefined).description,
            Symbol(null).description);
console.log(Symbol.for("k") === Symbol.for("k"),
            Symbol.keyFor(Symbol.for("k")), Symbol.keyFor(s1));
console.log(Symbol.iterator, Symbol.toStringTag, Symbol.hasInstance);
try { new Symbol(); } catch (e) { console.log(e.name, e.message); }
try { console.log(s1 + ""); } catch (e) { console.log(e.name, e.message); }
try { console.log(`${s1}`); } catch (e) { console.log(e.name, e.message); }
try { console.log(+s1); } catch (e) { console.log(e.name, e.message); }
try { console.log(Number(s1)); } catch (e) { console.log(e.name, e.message); }
console.log(Object.prototype.toString.call(s1),
            Object.prototype.toString.call(1),
            Object.prototype.toString.call("x"),
            Object.prototype.toString.call(true),
            Object.prototype.toString.call(null),
            Object.prototype.toString.call(undefined),
            Object.prototype.toString.call([]),
            Object.prototype.toString.call(new Map()),
            Object.prototype.toString.call(new Set()),
            Object.prototype.toString.call(Promise.resolve()),
            Object.prototype.toString.call(new Error("m")),
            Object.prototype.toString.call(function(){}));
// symbol property keys
const o = { a: 1, [s1]: 2, b: 3 };
o[s2] = 4;
console.log(o, Object.keys(o), Object.getOwnPropertySymbols(o).length,
            o[s1], s1 in o, o.hasOwnProperty(s2));
console.log(JSON.stringify(o));
const o2 = { ...o };
console.log(o2[s1], o2[s2], o2.a);
const o3 = Object.assign({}, o);
console.log(o3[s1], o3[s2]);
const { a, ...rest } = o;
console.log(rest[s1], rest.b, rest.a);
delete o[s2];
console.log(s2 in o, Object.getOwnPropertySymbols(o).length);
// symbol Map/Set keys
const m = new Map([[s1, "one"], [s2, "two"]]);
console.log(m.get(s1), m.get(s2), m.has(Symbol("d")), m.size);
const st = new Set([s1, s1, s2]);
console.log(st.size, st.has(s1));
// custom iterable + for-of + spread + destructuring
class Range {
  constructor(n) { this.n = n; }
  [Symbol.iterator]() {
    let i = 0; const n = this.n;
    return { next() { return i < n ? { value: i++, done: false }
                                   : { value: undefined, done: true }; } };
  }
}
let sum = 0;
for (const v of new Range(5)) sum += v;
console.log(sum, [...new Range(4)], Math.max(...new Range(4)));
const [r0, , r2, ...rrest] = new Range(6);
console.log(r0, r2, rrest);
let chars = "";
for (const ch of "abc") chars += ch;
console.log(chars);
console.log([... "xy"], [...new Map([[1, 2]])], [...new Set([7, 7, 8])]);
const [d0, d1 = 99] = [5];
console.log(d0, d1);
const [e0, ...erest] = "hello";
console.log(e0, erest.join(""));
function fargs(a, b, c) { return [a, b, c].join("-"); }
console.log(fargs(...new Range(3)));
console.log(Array.from(new Range(3)), Array.from("ab"),
            Array.from({ length: 2, 0: "x" }), Array.from(123),
            Array.from([1, 2], x => x * 10));
// iterator close on break/return/throw, not on continue/exhaustion
function tracked(log) {
  let i = 0;
  return { [Symbol.iterator]() { return this; },
           next() { return i < 10 ? { value: i++, done: false }
                                  : { value: undefined, done: true }; },
           return() { log.push("closed"); return {}; } };
}
let log = [];
for (const v of tracked(log)) { if (v === 2) break; }
console.log("break", log.join(","));
log = [];
for (const v of tracked(log)) { if (v < 2) continue; break; }
console.log("continue+break", log.join(","));
log = [];
for (const v of tracked(log)) { /* exhaust */ }
console.log("exhaust", log.length);
log = [];
function early() { for (const v of tracked(log)) return v; }
console.log("return", early(), log.join(","));
log = [];
try { for (const v of tracked(log)) { throw new Error("boom"); } }
catch (e) { console.log("throw", e.message, log.join(",")); }
log = [];
const [only] = tracked(log);
console.log("partial destructure", only, log.join(","));
// close errors: break propagates, body throw wins
const badClose = { [Symbol.iterator]() { return this; },
  next() { return { value: 1, done: false }; },
  return() { throw new Error("closefail"); } };
try { for (const v of badClose) break; }
catch (e) { console.log("close throw on break", e.message); }
try { for (const v of badClose) throw new Error("bodyfail"); }
catch (e) { console.log("body throw wins", e.message); }
const primClose = { [Symbol.iterator]() { return this; },
  next() { return { value: 1, done: false }; },
  return() { return 42; } };
try { for (const v of primClose) break; }
catch (e) { console.log("prim close", e.name, e.message); }
// iterator validation errors
try { for (const v of 123) {} } catch (e) { console.log(e.name, e.message); }
try { for (const v of {}) {} } catch (e) { console.log(e.name, e.message); }
try { for (const v of null) {} } catch (e) { console.log(e.name, e.message); }
try { for (const v of undefined) {} } catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]: 1 }) {} }
catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]: undefined }) {} }
catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]() { return 42; } }) {} }
catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]() { return {}; } }) {} }
catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]() {
  return { next: 1 }; } }) {} }
catch (e) { console.log(e.name, e.message); }
try { for (const v of { [Symbol.iterator]() {
  return { next() { return 42; } }; } }) {} }
catch (e) { console.log(e.name, e.message); }
try { const [x] = 123; } catch (e) { console.log(e.name, e.message); }
try { console.log([...{}]); } catch (e) { console.log(e.name, e.message); }
// builtin iterators are themselves iterable
const ait = [10, 20][Symbol.iterator]();
console.log(ait.next(), ait.next(), ait.next(), [...ait]);
console.log([...[1, 2].keys()], [...[1, 2].values()],
            [...[1, 2].entries()]);
console.log([..."ab"], [...new Map([[1, 2]]).entries()],
            [...new Set([3]).values()]);
// Symbol.toStringTag + hasInstance
class Tagged { get [Symbol.toStringTag]() { return "Tagged"; } }
console.log(Object.prototype.toString.call(new Tagged()));
class Even {
  static [Symbol.hasInstance](x) { return typeof x === "number" && x % 2 === 0; }
}
console.log(4 instanceof Even, 5 instanceof Even, "x" instanceof Even);
class Base {}
class Derived extends Base {}
console.log(new Derived() instanceof Base, new Base() instanceof Derived);
// Symbol.toPrimitive
const prim = { [Symbol.toPrimitive](h) {
  return h === "string" ? "S" : h === "number" ? 7 : "D"; } };
console.log(prim + 1, `${prim}`, +prim, prim == "D");
// Promise combinators over iterables
Promise.all(new Set([Promise.resolve(1), 2])).then(v =>
  console.log("promise set", v.join(",")));
Promise.all(123).catch(e => console.log("promise rej", e.name, e.message));
// GC pressure with symbol keys
let keep = [];
for (let i = 0; i < 2000; i++) {
  const k = Symbol("k" + i);
  keep.push({ [k]: i, k });
}
let gsum = 0;
for (const e of keep) gsum += e[e.k];
console.log("gc symbols", gsum);
