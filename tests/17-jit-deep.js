// JIT deepening (A4): register allocation across self-calls,
// direct-register superinstructions, compare-branch fusion,
// Math imul/clz32/pow-int, polymorphic guards, OSR leaf inlining.
// Every case must match Node exactly, including bail/deopt paths.

// --- many numeric locals in registers, loop-carried chains ---
function manyLocals(n) {
  let a = 1, b = 2, c = 3, d = 4, e = 5, f = 6, g = 7, h = 8;
  for (let i = 0; i < n; i++) {
    a += i; b += a % 97; c += b % 89; d += c % 83;
    e += d % 79; f += e % 73; g += f % 71; h += g % 67;
  }
  return a + b + c + d + e + f + g + h;
}
console.log(manyLocals(200000));

// --- self-recursion with extra locals live across calls ---
function fibAcc(n, acc) {
  let t = acc + n;
  if (n < 2) return t;
  return fibAcc(n - 1, t) + fibAcc(n - 2, acc);
}
console.log(fibAcc(20, 0));
function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
console.log(fib(25));

// --- compare-branch fusion: all relations, NaN bounds ---
function cmpLoop(n, mode) {
  let s = 0;
  if (mode === 0) { for (let i = 0; i < n; i++) s += i; }
  if (mode === 1) { for (let i = 0; i <= n; i++) s += i; }
  if (mode === 2) { for (let i = n; i > 0; i--) s += i; }
  if (mode === 3) { for (let i = n; i >= 0; i--) s += i; }
  return s;
}
console.log(cmpLoop(10000, 0), cmpLoop(10000, 1), cmpLoop(10000, 2), cmpLoop(10000, 3));
console.log(cmpLoop(NaN, 0), cmpLoop(NaN, 2));
let dw = 0; do { dw++; } while (dw < 5000);
console.log(dw);
let dw2 = 0; do { dw2++; } while (dw2 < NaN);
console.log(dw2);

// --- inc/dec + libm in same loop (register clobber discipline) ---
function libmLoop(n) {
  let s = 0;
  for (let i = 1; i < n; i++) { s += Math.sqrt(i) + Math.pow(i, 1.5) % 7; }
  return Math.floor(s);
}
console.log(libmLoop(50000));

// --- Math imul / clz32 edges, JIT loop + interpreter ---
console.log(Math.imul(3, 4), Math.imul(-1, 8), Math.imul(0xffffffff, 5),
  Math.imul(2147483647, 2147483647), Math.imul(-2147483648, -1),
  Math.imul(1e21, 3), Math.imul(NaN, 3), Math.imul(Infinity, 2),
  Math.imul(-0, 5), Math.imul(4294967296, 7), Math.imul(0.5, 3));
console.log(Math.clz32(1), Math.clz32(0), Math.clz32(-1), Math.clz32(0x80000000),
  Math.clz32(NaN), Math.clz32(Infinity), Math.clz32(1e21), Math.clz32(-0),
  Math.clz32(4294967296), Math.clz32(3.7));
function imulLoop(n) {
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.imul(i, 2654435761) + Math.clz32(i + 1);
  return s;
}
console.log(imulLoop(200000));
function imulHuge(a, b) {
  let s = 0;
  for (let i = 0; i < 300; i++) s += Math.imul(a, b) + Math.clz32(a);
  return s;
}
console.log(imulHuge(1e21, 3), imulHuge(NaN, 3), imulHuge(Infinity, 2),
  imulHuge(-2147483649, 7), imulHuge(-0, 9));

// --- Math.pow small-exponent specials incl -0 / NaN ---
console.log(Math.pow(3, 2), Math.pow(NaN, 0), Math.pow(5, 0), Math.pow(5, 1),
  Math.pow(2, -1), Math.pow(9, 0.5), Math.pow(-4, 0.5),
  1 / Math.pow(-0, 0.5), 1 / Math.pow(-0, 2), Math.pow(0, -1));
function powLoop(x, y) {
  let s = 0;
  for (let i = 0; i < 300; i++) s += Math.pow(x, y);
  return s;
}
console.log(powLoop(9, 2), powLoop(-4, 0.5), powLoop(2, -1),
  powLoop(NaN, 0), powLoop(3, NaN), Math.floor(powLoop(1.5, 1.5) * 1000));
console.log(Math.LN2, Math.LN10, Math.LOG2E, Math.LOG10E, Math.SQRT1_2, Math.SQRT2);

// --- Math overwrite / delete: fast path + JIT guards must miss ---
let savedFloor = Math.floor;
function floorLoop(n) {
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.floor(i * 0.5);
  return s;
}
console.log(floorLoop(10000));
Math.floor = function (x) { return 1000 + x; };
console.log(Math.floor(1.5), floorLoop(10));
Math.floor = savedFloor;
console.log(Math.floor(1.5), floorLoop(10000));
delete Math.clz32;
console.log(typeof Math.clz32);
Math.clz32 = function (x) { return 77; };
console.log(Math.clz32(1));

// --- polymorphic property guards: 1..5 shapes, OSR + function ---
function polySum(a) {
  let s = 0;
  for (let r = 0; r < 300; r++)
    for (let i = 0; i < a.length; i++) s += a[i].x;
  return s;
}
for (let shapes = 1; shapes <= 5; shapes++) {
  let a = [];
  for (let i = 0; i < 200; i++) {
    let m = i % shapes;
    if (m === 0) a.push({ x: i });
    else if (m === 1) a.push({ y: 1, x: i });
    else if (m === 2) a.push({ y: 1, z: 2, x: i });
    else if (m === 3) a.push({ y: 1, z: 2, w: 3, x: i });
    else a.push({ y: 1, z: 2, w: 3, v: 4, x: i });
  }
  console.log(shapes, polySum(a));
}
// shape change + type change mid-loop (guard bail, exact resume)
let pts = [];
for (let i = 0; i < 100; i++) pts.push({ x: i, y: i * 2 });
let ps = 0;
for (let r = 0; r < 500; r++) {
  for (let i = 0; i < 100; i++) ps += pts[i].x;
  if (r === 250) { pts[50].z = 9; pts[51].x = null; }
  if (r === 251) { pts[51].x = 51; }
}
console.log(ps);
delete pts[52].x;
console.log(pts[52].x);
pts[52].x = "52";
console.log(pts[52].x + 1);

// --- OSR leaf inlining: closures, params, branches, bool return ---
function counter() { let c = 0; return () => ++c; }
let cs = [];
for (let i = 0; i < 100; i++) cs.push(counter());
let csSum = 0;
for (let r = 0; r < 1000; r++)
  for (let i = 0; i < 100; i++) csSum += cs[i]();
console.log(csSum);

function leaf(x) { let y = x * 2; if (y > 100) return y - 1; return y + 1; }
let leafSum = 0;
for (let i = 0; i < 100000; i++) leafSum += leaf(i % 97);
console.log(leafSum);

function isBig(x) { return x > 50; }
let bigCount = 0;
for (let i = 0; i < 100000; i++) if (isBig(i % 97)) bigCount++;
console.log(bigCount);

let base = 10;
function addBase(x) { base += 1; return x + base; }
let abSum = 0;
for (let i = 0; i < 50000; i++) abSum += addBase(i % 13);
console.log(abSum, base);

// callee swapped mid-loop: fid guard must bail, no double store
function mkCounter() { let c = 100; return () => ++c; }
let fns = [mkCounter()];
let swapSum = 0;
for (let i = 0; i < 20000; i++) {
  swapSum += fns[0]();
  if (i === 10000) fns[0] = mkCounter();
  if (i === 15000) fns[0] = function () { return 7; };
}
console.log(swapSum);

// upvalue becomes a string mid-loop: entry guard bails
let cell = 1;
function bumpCell() { return ++cell; }
let cellSum = 0;
for (let i = 0; i < 20000; i++) {
  cellSum += bumpCell();
  if (i === 10000) cell = "5";
  if (i === 10001) cell = 20000;
}
console.log(cellSum, cell);

// polymorphic call site (two fids): stays correct interpreted
function incA(x) { return x + 1; }
function incB(x) { return x + 2; }
let polyCall = 0;
for (let i = 0; i < 50000; i++) {
  let f = (i % 2 === 0) ? incA : incB;
  polyCall += f(i % 31);
}
console.log(polyCall);

// ineligible callees: Math inside, recursion, string return
function withMath(x) { return Math.floor(x * 1.5); }
let wmSum = 0;
for (let i = 0; i < 50000; i++) wmSum += withMath(i % 41);
console.log(wmSum);
function fact(n) { return n <= 1 ? 1 : n * fact(n - 1); }
let factSum = 0;
for (let i = 0; i < 20000; i++) factSum += fact(i % 10);
console.log(factSum);

// --- overflow / infinity in JIT loops ---
function ovf(n) { let s = 1; for (let i = 0; i < n; i++) s *= 2; return s; }
console.log(ovf(2000), ovf(10));
let big = 0;
for (let i = 0; i < 100000; i++) big += 1e308;
console.log(big);
