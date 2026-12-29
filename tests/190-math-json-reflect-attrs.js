// Math/JSON/Reflect members are non-enumerable; Math
// constants are locked.
console.log(Object.keys(Math).length, Object.keys(JSON).length,
  Object.keys(Reflect).length);
["PI", "E", "LN2", "SQRT2"].forEach(function (k) {
  var d = Object.getOwnPropertyDescriptor(Math, k);
  console.log(k, d.writable, d.enumerable, d.configurable);
});
Math.PI = 3;
console.log(Math.PI);
console.log((function () {
  "use strict";
  try { Math.PI = 3; return "no-throw"; }
  catch (e) { return e.name; }
})());
var d = Object.getOwnPropertyDescriptor(Math, "max");
console.log("max", d.writable, d.enumerable, d.configurable,
  Math.max.length, Math.max.name);
console.log(JSON.stringify({ a: 1 }), JSON.parse('{"a":1}').a,
  Reflect.get({ b: 2 }, "b"));
