// undefined/NaN/Infinity: sloppy assignment no-ops, strict
// throws TypeError.
NaN = 5; Infinity = 5; undefined = 5;
console.log(Number.isNaN(NaN), Infinity, undefined);
console.log((function () {
  "use strict";
  var out = [];
  try { NaN = 5; } catch (e) { out.push(e.name); }
  try { Infinity = 5; } catch (e) { out.push(e.name); }
  try { undefined = 5; } catch (e) { out.push(e.name); }
  return out.join(",");
})());
["undefined", "NaN", "Infinity"].forEach(function (k) {
  var d = Object.getOwnPropertyDescriptor(globalThis, k);
  console.log(k, d.writable, d.enumerable, d.configurable);
});
