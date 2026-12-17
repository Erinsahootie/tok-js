// Parse gaps: private fields, logical assignment, tagged
// templates, labels, eval/Function, normalize, WeakRef,
// FinalizationRegistry, Array.fromAsync, TDZ, class fields.
let a = 0; a ||= 5; console.log(a); a &&= 7; console.log(a);
let b = null; b ??= 3; console.log(b); b ??= 4; console.log(b);
let o = { x: 0, y: 2 }; o.x ||= 9; o.y &&= 8; console.log(o.x, o.y);
let calls = 0; const idx = () => { calls++; return "x"; };
o[idx()] ||= 1; console.log(calls, o.x);
let rhs = 0; let c = 1; c ||= (rhs++, 2); console.log(c, rhs);

function tag(s, x, y) { return [s[0], s.raw[0], x, s[1], y, s[2],
  Object.isFrozen(s), Object.isFrozen(s.raw)].join("|"); }
console.log(tag`a\n${1}b${2}c`);
console.log(String.raw`x\t${3}y`);
const seen = [];
for (let i = 0; i < 2; i++) seen.push((s => s)`same${i}`);
console.log(seen[0] === seen[1]);
function bad(s) { return [String(s[0]), s.raw[0]].join("|"); }
console.log(bad`\u{110000}`);
const holder = { n: 10, tag(s, x) { return this.n + x; } };
console.log(holder.tag`v${5}`);

outer: for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 3; j++) {
    if (j === 1) continue outer;
    if (i === 2) break outer;
    console.log("loop", i, j);
  }
}
block: { console.log("in-block"); break block; console.log("never"); }
a1: b1: for (let i = 0; i < 2; i++) { if (i === 1) break a1; console.log("nest", i); }

class Counter {
  #v = 3;
  static #made = 0;
  static pub = 10;
  static { Counter.pub += 1; }
  pubField = 7;
  constructor() { Counter.#made++; }
  get v() { return this.#v; }
  set v(x) { this.#v = x; }
  #inc() { return ++this.#v; }
  inc() { return this.#inc(); }
  static made() { return Counter.#made; }
  static get sp() { return Counter.#made + 100; }
  has(o) { return #v in o; }
}
const c1 = new Counter(); const c2 = new Counter();
console.log(c1.v, c1.inc(), c1.v, Counter.made(), Counter.sp, Counter.pub, c1.pubField);
c1.v = 20; console.log(c1.v, c1.has(c1), c1.has({}), Object.keys(c1).join(","));
try { Counter.prototype.inc.call({}); } catch (e) { console.log("brand", e.name); }
class Sub extends Counter { extra() { return this.v + 1; } }
console.log(new Sub().extra());
const maybe = null; console.log(maybe?.v);
class Opt { #x = 5; get(o) { return o?.#x; } }
console.log(new Opt().get(new Opt()), new Opt().get(null));
class Acc { #n = 1; get #d() { return this.#n * 2; } set #d(x) { this.#n = x / 2; }
  run() { this.#d = 10; return this.#d; } }
console.log(new Acc().run());

console.log(eval("1 + 2"));
globalThis.__ev = 4; console.log(eval("__ev + 1"));
console.log((0, eval)("typeof this"));
let local = 6;
function readLocal() { return eval("local + 1"); }
console.log(readLocal());
function writeLocal() { let q = 1; eval("q = 9"); return q; }
console.log(writeLocal());
function argsThis() { return eval("arguments.length + ':' + this.tag"); }
console.log(argsThis.call({ tag: "T" }, 1, 2));
try { eval("var ="); } catch (e) { console.log("eval-syn", e.name); }
try { eval("throw new RangeError('r')"); } catch (e) { console.log("eval-throw", e.name); }
console.log(eval("42"), eval(42));
const fn = new Function("a", "b", "return a * b;");
console.log(fn(6, 7), fn.name, fn.length, Function.prototype.constructor === Function);
try { new Function("return +"); } catch (e) { console.log("fn-syn", e.name); }
class Vault { #v = 41; open() { return eval("this.#v + 1"); } }
console.log(new Vault().open());
console.log(eval("'use strict'; typeof this"));

console.log("é".normalize("NFC").length,
  "é".normalize("NFD").length,
  "ﬁ".normalize().length,
  "ﬁ".normalize("NFKC"),
  "Ａ".normalize("NFKD"),
  "가".normalize("NFD").length);
try { "x".normalize("bogus"); } catch (e) { console.log("norm", e.name); }
try { String.prototype.normalize.call(null); } catch (e) { console.log("norm-null", e.name); }

const target = { id: 1 };
const wr = new WeakRef(target);
console.log(wr.deref() === target, Object.prototype.toString.call(wr));
try { new WeakRef(3); } catch (e) { console.log("wr", e.name); }
let cleaned = 0;
const fr = new FinalizationRegistry(() => { cleaned++; });
const token = {};
fr.register(target, "held", token);
console.log(fr.unregister(token), fr.unregister(token),
  Object.prototype.toString.call(fr), cleaned);
try { fr.register(target, target); } catch (e) { console.log("fr", e.name); }

try { console.log(tdzX); } catch (e) { console.log("tdz", e.name); }
let tdzX = 1; console.log(tdzX);
{ try { console.log(tdzY); } catch (e) { console.log("tdz2", e.name); }
  let tdzY = 2; console.log(tdzY); }
let noInit; console.log(noInit);
try { typeof tdzW; } catch (e) { console.log("tdz3", e.name); }
let tdzW = 3; console.log(typeof tdzW);
try { tdzQ = 5; } catch (e) { console.log("tdz4", e.name); }
let tdzQ; console.log(tdzQ);
const tdzFn = () => { try { return tdzB; } catch (e) { return e.name; } };
let tdzB = 8; console.log(tdzFn(), tdzB);

Array.fromAsync([1, 2, 3]).then(v => console.log("fa", v.join(",")));
Array.fromAsync({ length: 2, 0: "a", 1: "b" },
  async (x, i) => x + i).then(v => console.log("fa2", v.join(",")));
async function* agen() { yield 4; yield 5; }
Array.fromAsync(agen()).then(v => console.log("fa3", v.join(",")));
Array.fromAsync(new Set([6, 7]), x => x * 2)
  .then(v => console.log("fa4", v.join(",")));
Array.fromAsync(null).then(() => console.log("fa-bad"),
  e => console.log("fa5", e.name));
console.log("fromAsync-len", Array.fromAsync.length);
