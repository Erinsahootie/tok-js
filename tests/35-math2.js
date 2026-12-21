// Math completion: hypot/log2/log10/log1p/expm1/cbrt/hyperbolics/
// fround -- values, edges, hot (JIT) + cold (interpreter) paths.
console.log(Math.hypot(), Math.hypot(3, 4), Math.hypot(3, 4, 12),
            Math.hypot(-5), Math.hypot("3", "4"), Math.hypot(null));
console.log(Math.hypot(Infinity, NaN), Math.hypot(NaN, Infinity),
            Math.hypot(NaN), Math.hypot(1e308, 1e308), Math.hypot(0, -0));
console.log(Math.log2(8), Math.log2(1), Math.log2(0), Math.log2(-1),
            Math.log10(1000), Math.log10(0), Math.log2("16"));
console.log(Math.log1p(0), 1 / Math.log1p(-0), Math.log1p(-1),
            Math.log1p(Math.E - 1), Math.expm1(0), 1 / Math.expm1(-0),
            Math.expm1(1), Math.expm1(-Infinity));
console.log(Math.cbrt(27), Math.cbrt(-27), Math.cbrt(0),
            1 / Math.cbrt(-0), Math.cbrt(Infinity), Math.cbrt(NaN));
console.log(Math.sinh(0), 1 / Math.sinh(-0), Math.sinh(1), Math.cosh(0),
            Math.cosh(1), Math.tanh(0), Math.tanh(1), Math.tanh(Infinity),
            Math.tanh(-Infinity));
console.log(Math.asinh(0), 1 / Math.asinh(-0), Math.asinh(1),
            Math.acosh(1), Math.acosh(0.5), Math.acosh(2),
            Math.atanh(0), Math.atanh(0.5), Math.atanh(1), Math.atanh(-1),
            Math.atanh(2));
console.log(Math.fround(1.337), Math.fround(1.5), Math.fround(-1.5),
            Math.fround(0), 1 / Math.fround(-0), Math.fround(NaN),
            Math.fround(Infinity), Math.fround("1.337"));
console.log(Math.fround(16777217), Math.fround(16777219),
            Math.fround(1 + 2 ** -24), Math.fround(1 + 3 * 2 ** -24),
            Math.fround(2 ** -149), Math.fround(2 ** -150),
            Math.fround(3 * 2 ** -150), Math.fround(5 * 2 ** -150),
            Math.fround(-(2 ** -150)));
console.log(Math.fround(3.4028234663852886e38), Math.fround(3.4028235e38),
            Math.fround(3.4028236e38), Math.fround(2 ** 128),
            Math.fround(-3.4028236e38), Math.fround(1e-45),
            Math.fround(1.17549435e-38));
console.log(typeof Math.hypot, typeof Math.fround, typeof Math.sinh,
            "hypot" in Math, "fround" in Math);
// hot loop: JIT intrinsics for hypot(2-arg)/log2/.../atanh, and
// fround via the general builtin call from compiled code
function m(x) {
  let s = 0;
  for (let i = 1; i < 1000; i++) {
    s += Math.hypot(i, 3) + Math.log2(i) + Math.log10(i) +
         Math.log1p(i / 100) + Math.expm1(i / 1000) + Math.cbrt(i) +
         Math.sinh(i / 1000) + Math.cosh(i / 1000) + Math.tanh(i / 100) +
         Math.asinh(i / 100) + Math.acosh(1 + i / 100) +
         Math.atanh(i / 2000) + Math.fround(i / 3);
  }
  return s + x;
}
console.log(m(1), m(2), m(3));
// overwrite must be honoured on hot and cold paths alike
let origLog2 = Math.log2;
Math.log2 = function(v) { return v + 100; };
console.log(m(1), Math.log2(8));
Math.log2 = origLog2;
console.log(m(1), Math.log2(8));
let origHypot = Math.hypot;
Math.hypot = function(a, b) { return a - b; };
console.log(Math.hypot(3, 4), m(1));
Math.hypot = origHypot;
console.log(Math.hypot(3, 4));
// single-term hot loops: register-allocated locals must not live
// across the new libm calls (xmm clobber regression)
function h1(){let s=0;for(let i=1;i<2000;i++){s+=Math.hypot(i,3);}return s;}
function h2(){let s=0;for(let i=1;i<2000;i++){s+=Math.log2(i+1);}return s;}
function h3(){let s=0;for(let i=1;i<2000;i++){s+=Math.cbrt(i);}return s;}
function h4(){let s=0;for(let i=1;i<2000;i++){s+=Math.sinh(i/1000);}return s;}
console.log(h1(),h1(),h2(),h2(),h3(),h3(),h4(),h4());
