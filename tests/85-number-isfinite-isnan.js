// Number.isFinite/isNaN do not coerce; globals do (Test262
// built-ins/Number/isFinite, isNaN vs global isFinite/isNaN).
for (const x of ["10", null, true, undefined, 10, NaN, Infinity, -Infinity, 10.5, {}, []]) {
  console.log(String(x), Number.isFinite(x), Number.isNaN(x), isFinite(x), isNaN(x));
}
console.log(Number.isFinite === isFinite, Number.isNaN === isNaN);
console.log(Number.isFinite.length, Number.isNaN.length, Number.isFinite.name);
console.log(Number.isInteger("10"), Number.isSafeInteger("10"));
