// JIT stage 2: Math intrinsics + exact NaN/-0/Infinity edges.
function m(x) {
  let s = 0;
  for (let i = 0; i < 1000; i++) {
    s += Math.sqrt(i) + Math.abs(-i) + Math.floor(i / 3) + Math.ceil(i / 7) +
         Math.trunc(-i / 5) + Math.sign(i - 500) + Math.round(i / 4) +
         Math.max(i, 10) + Math.min(i, 900) + Math.pow(1.001, i % 50) +
         Math.log(i + 1) + Math.exp(i / 1000) + Math.sin(i) + Math.cos(i) +
         Math.tan(i / 100) + Math.asin((i % 100) / 100) +
         Math.acos((i % 100) / 100) + Math.atan(i) + Math.atan2(i, 3);
  }
  return s + x;
}
console.log(m(1), m(2));
console.log(Math.sqrt(-1), Math.sqrt(-0), 1 / Math.sqrt(-0), Math.abs(-0),
            Math.floor(-0), 1 / Math.floor(-0.5), Math.ceil(-0.5),
            1 / Math.ceil(-0.5));
console.log(Math.trunc(-0.5), 1 / Math.trunc(-0.5), Math.sign(-0),
            1 / Math.sign(-0), Math.sign(NaN), Math.sign(0));
console.log(Math.round(2.5), Math.round(-2.5), Math.round(-0.5),
            1 / Math.round(-0.5), Math.round(0.49999999999999994),
            Math.round(4503599627370497));
console.log(Math.max(1, NaN), Math.max(NaN, 1), Math.min(1, NaN),
            1 / Math.max(-0, 0), 1 / Math.max(0, -0), 1 / Math.min(-0, 0),
            1 / Math.min(0, -0), Math.max(), Math.min());
console.log(Math.max(1, 2, 3), Math.min(3, 2, 1), Math.pow(NaN, 0),
            Math.pow(1, NaN), Math.pow(-1, Infinity), Math.log(-1),
            Math.exp(1000));
function hot(x) {
  let s = 0;
  for (let i = 0; i < 1000; i++) {
    s += Math.sqrt(i + x) + Math.max(i, 5) + Math.round(i / 3);
  }
  return s;
}
console.log(hot(1), hot(2), hot(3));
let s2 = 0;
for (let i = 0; i < 100000; i++) { s2 += Math.sqrt(i); }
console.log(s2);
console.log(Math.PI, Math.E);
function pi(x) {
  let s = 0;
  for (let i = 0; i < 1000; i++) { s += Math.PI * x; }
  return s;
}
console.log(pi(2), pi(3));
let origSqrt = Math.sqrt;
Math.sqrt = function(v) { return v + 100; };
console.log(hot(1));
Math.sqrt = origSqrt;
console.log(hot(1));
