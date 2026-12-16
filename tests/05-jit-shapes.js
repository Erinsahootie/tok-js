// JIT stage 2: shape-guarded property loads, poly shapes, bailouts.
function dist2(p) {
  let s = 0;
  for (let i = 0; i < 1000; i++) { s += p.x * p.x + p.y * p.y; }
  return s;
}
console.log(dist2({x: 3, y: 4}));
console.log(dist2({y: 4, x: 3}));
console.log(dist2({x: 3, y: 4, z: 9}));
console.log(dist2({a: 0, x: 3, y: 4}));
console.log(dist2({x: 3, b: 0, y: 4}));
console.log(dist2({x: 3, y: 4, c: 0, d: 0}));
let p = {x: 1, y: 2};
console.log(dist2(p));
p.z = 5;
console.log(dist2(p));
p.x = null;
console.log(dist2(p));
delete p.y;
console.log(dist2(p));
p.x = 1; p.y = 2;
console.log(dist2(p));

function getx(o) { return o.x * 2; }
let s = 0;
for (let i = 0; i < 500; i++) s += getx({x: i});
console.log(s);
for (let i = 0; i < 500; i++) s += getx({y: 1, x: i});
console.log(s);
console.log(getx({x: "21"}));
console.log(getx({}));
console.log(getx({x: true}));

function sumArr(a) {
  let t = 0;
  for (let i = 0; i < a.length; i++) { t += a[i]; }
  return t;
}
let arr = [];
for (let i = 0; i < 100; i++) arr.push(i);
console.log(sumArr(arr), sumArr(arr));
arr[50] = "5";
console.log(sumArr(arr));
console.log(sumArr([1.5, 2.5, 3]));

function idx(a, i) { return a[i] * 10; }
let t2 = 0;
for (let i = 0; i < 300; i++) t2 += idx(arr, i % 10);
console.log(t2);
console.log(idx(arr, 1000));
console.log(idx(arr, 1.5));
console.log(idx(arr, -1));

var counter = 41;
function readGlobal(x) {
  let t = 0;
  for (let i = 0; i < 100; i++) { t += counter + x; }
  return t;
}
console.log(readGlobal(1), readGlobal(2));
counter = 100;
console.log(readGlobal(1));
counter = "7";
console.log(readGlobal(1));

function tail(n) { if (n === 0) return 7; return tail(n - 1); }
let t3 = 0;
for (let i = 0; i < 150; i++) t3 += tail(5);
console.log(t3);
function lt(a, b) { return a < b; }
let r = 0;
for (let i = 0; i < 200; i++) r = lt(1, 2);
console.log(r, typeof r);
function modpow(x) {
  let t = 0;
  for (let i = 1; i < 100; i++) { t += (i * x) % 7 + (i % 5) ** 2; }
  return t;
}
console.log(modpow(3), modpow(4));
console.log(NaN < 1, NaN > 1, 1 < NaN, NaN <= NaN);
