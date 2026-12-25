// Round 97: Uint8ClampedArray ties-to-even conversion and
// default TypedArray sort total order (NaN last, -0 < +0).
console.log(new Uint8ClampedArray(
  [0.5, 1.5, 2.5, 3.5, 4.5, 254.5, 255.5, -0.5, NaN,
   Infinity, -Infinity, 300, -5, 0.4999, 0.5001]).join(","));
var u = new Uint8ClampedArray(3);
u[0] = 2.5; u[1] = 3.5; u[2] = "12.5";
console.log(u.join(","));
console.log(Uint8ClampedArray.from([0.5, 1.5, 2.5]).join(","));
console.log(Uint8ClampedArray.of(2.5, 3.5).join(","));
var u2 = new Uint8ClampedArray(2);
u2.set([1.5, 2.5]);
console.log(u2.join(","));
console.log(new Uint8ClampedArray([1, 2, 3]).fill(2.5).join(","));
console.log(new Uint8ClampedArray([1]).map(function () {
  return 2.5;
}).join(","));

function show(a) {
  var out = [];
  for (var i = 0; i < a.length; i++)
    out.push(Object.is(a[i], -0) ? "-0" : String(a[i]));
  return out.join(",");
}
console.log(show(new Float64Array(
  [3, NaN, 1, Infinity, -Infinity, -0, 0]).sort()));
console.log(show(new Float64Array([0, -0]).sort()));
console.log(show(new Float64Array([-0, 0]).sort()));
console.log(show(new Float32Array([NaN, 2, NaN, -1]).sort()));
console.log(show(new Float16Array([NaN, 2, -1]).sort()));
console.log(show(new Float64Array([2, 1]).toSorted()));
console.log(new Int32Array([10, 2, 1, -5]).sort().join(","));
console.log(new Uint8Array([10, 2, 1]).sort().join(","));
console.log(new BigInt64Array([3n, -1n, 2n]).sort().join(","));
console.log(new BigUint64Array([3n, 1n, 2n]).sort().join(","));
console.log(show(new Float64Array([1, NaN, 3]).sort(
  function (a, b) { return b - a; })));
try { new Float64Array([1]).sort(42); } catch (e) {
  console.log(e.name + ": " + e.message);
}
