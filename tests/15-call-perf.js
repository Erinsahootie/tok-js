// A2 closure/call perf: capture semantics, recursion, arguments,
// this binding, exceptions through callbacks, mutation during
// map/filter/reduce, hot (JIT/batch) callback shapes.
// --- capture semantics ---
function counter() { let c = 0; return () => ++c; }
const c1 = counter(), c2 = counter();
console.log(c1(), c1(), c2(), c1());
let cs = [];
for (let i = 0; i < 3; i++) cs.push(() => i);
console.log(cs.map(f => f()).join(","));
cs = [];
for (var j = 0; j < 3; j++) cs.push(() => j);
console.log(cs.map(f => f()).join(","));
cs = [];
for (const x of [10, 20, 30]) cs.push(() => x);
console.log(cs.map(f => f()).join(","));
cs = [];
for (let [a, b] of [[1, 2], [3, 4]]) cs.push(() => a + b);
console.log(cs.map(f => f()).join(","));
cs = [];
for (let i = 0; i < 3; i++) { let y = i * 10; cs.push(() => y); }
console.log(cs.map(f => f()).join(","));
cs = [];
for (let i = 0; i < 3; i++) { let y; cs.push(() => y); y = i; }
console.log(cs.map(f => f()).join(","));
function outer() { let x = 10; function inner() { return x * 2; } return inner(); }
console.log(outer());
function makeAdder(n) { return x => x + n; }
console.log(makeAdder(5)(10), makeAdder(100)(1));
let shared = 1;
const incShared = () => ++shared;
console.log(incShared(), shared, incShared());
cs = [];
for (let i = 0; i < 3; i++) {
  try { throw i; } catch (e) { cs.push(() => e); }
}
console.log(cs.map(f => f()).join(","));
// --- recursion ---
function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
console.log(fib(20));
function tail(n, acc) { if (n === 0) return acc; return tail(n - 1, acc + n); }
console.log(tail(1000, 0));
function isEven(n) { return n === 0 ? true : isOdd(n - 1); }
function isOdd(n) { return n === 0 ? false : isEven(n - 1); }
console.log(isEven(100), isOdd(100));
const fact = function f(n) { return n <= 1 ? 1 : n * f(n - 1); };
console.log(fact(10));
// --- arguments / defaults / rest ---
function argInfo(a, b) { return arguments.length + ":" + a + ":" + b + ":" + arguments[2]; }
console.log(argInfo(1), argInfo(1, 2, 3));
function withDefaults(a = 5, b = a * 2) { return a + b; }
console.log(withDefaults(), withDefaults(3), withDefaults(3, 4));
function sumRest(first, ...rest) { return first + ":" + rest.length + ":" + rest.join("-"); }
console.log(sumRest(1, 2, 3, 4), sumRest(9));
function arrowArgs() { const g = () => arguments.length; return g(); }
console.log(arrowArgs(1, 2, 3));
// --- this binding ---
const obj = { v: 42, m(x) { return this.v + x; }, arrow: () => typeof this };
console.log(obj.m(1), obj["m"](2), obj.arrow());
const holder = { v: 7, get() { return this.v; } };
console.log(holder.get(), holder.get.call({ v: 9 }),
            holder.get.apply({ v: 8 }), holder.get.bind({ v: 5 })());
const fns = [x => x * 2, function (x) { return x + 100; }];
console.log(fns[0](21), fns[1](1));
const methods = { a(x) { return x + 1; }, b(x) { return x + 2; } };
let msum = 0;
for (const k of ["a", "b", "a"]) msum += methods[k](10);
console.log(msum);
// method shadowing / replacement (inline-cache invalidation)
const sh = { m() { return 1; } };
console.log(sh.m(), sh.m());
sh.m = function () { return 2; };
console.log(sh.m());
const arrShadow = [1, 2, 3];
console.log(arrShadow.map(x => x * 2).join(","));
arrShadow.map = function (f) { return [99]; };
console.log(arrShadow.map(x => x).join(","));
delete arrShadow.map;
console.log(arrShadow.map(x => x * 3).join(","));
class Animal { speak() { return "generic"; } }
class Dog extends Animal { speak() { return "woof"; } }
const dog = new Dog(), animal = new Animal();
console.log(dog.speak(), animal.speak(), dog.speak());
// --- exceptions through callbacks ---
try {
  [1, 2, 3].map(x => { if (x === 2) throw new Error("boom" + x); return x; });
  console.log("no throw");
} catch (e) { console.log("caught", e.message); }
try {
  [1, 2, 3, 4].filter(x => { if (x === 3) throw "str-throw"; return true; });
} catch (e) { console.log("caught", e); }
let seen = [];
try {
  [1, 2, 3].reduce((p, c) => { seen.push(c); if (c === 2) throw 42; return p + c; }, 0);
} catch (e) { console.log("caught", e, seen.join(",")); }
let fin = 0;
try {
  [1].forEach(() => { throw new Error("x"); });
} catch (e) { console.log("caught", e.message); } finally { fin = 1; }
console.log("finally", fin);
// --- mutation during map/filter/reduce ---
let a = [1, 2, 3];
console.log(a.map(x => { a.push(99); return x * 2; }).join(","), a.length);
a = [1, 2, 3, 4];
console.log(a.map((x, i) => { if (i === 0) delete a[2]; return x * 10; }).join(","));
a = [1, 2, 3];
console.log(a.map((x, i) => { if (i === 0) a[1] = 50; return x; }).join(","));
a = [1, 2, 3, 4];
console.log(a.filter((x, i) => { if (i === 0) a.length = 2; return true; }).join(","));
a = [1, 2, 3];
console.log(a.map((x, i) => { if (i === 0) a[1] = "s"; return x; }).join(","));
a = [1, , 3];
console.log(a.map(x => x * 2).join(","), 1 in a.map(x => x));
console.log([1, , 3].filter(x => true).join(","));
console.log([1, , 3].reduce((p, c) => p + c, 0));
console.log([, , 5].reduce((p, c) => p + c));
const ctx = { mul: 10 };
console.log([1, 2].map(function (x) { return x * this.mul; }, ctx).join(","));
console.log([1, 2, 3].map((x, i, arr) => x + i + arr.length).join(","));
// --- hot shapes: JIT'd / batched callbacks must stay exact ---
let big = [];
for (let i = 0; i < 5000; i++) big.push(i);
console.log(big.map(x => x * 2)[4999],
            big.filter(x => x % 3 === 0).length,
            big.reduce((p, c) => p + c, 0));
console.log(big.map(x => x % 2 === 0)[3], typeof big.map(x => x % 2 === 0)[3]);
let tick = 0;
console.log(big.map(x => x + (++tick))[4999], tick);
const hotCounter = counter();
let hs = 0;
for (let i = 0; i < 10000; i++) hs += hotCounter();
console.log(hs, hotCounter());
function hotMethod(o) { return o.m(2); }
const hm = { m(x) { return x * 3; } };
let hms = 0;
for (let i = 0; i < 1000; i++) hms += hotMethod(hm);
console.log(hms);
let boolSum = 0;
function lt(a, b) { return a < b; }
for (let i = 0; i < 1000; i++) if (lt(i, 500)) boolSum++;
console.log(boolSum, typeof lt(1, 2));
