// Standard global properties: writable, non-enumerable,
// configurable; undefined/NaN/Infinity locked (Test262
// global property attributes).
for (const k of ["undefined", "NaN", "Infinity", "globalThis", "eval",
                 "parseInt", "parseFloat", "isNaN", "isFinite",
                 "Object", "Array", "Math", "JSON", "Promise",
                 "encodeURIComponent"]) {
  const d = Object.getOwnPropertyDescriptor(globalThis, k);
  console.log(k, d.writable, d.enumerable, d.configurable);
}
console.log(Object.keys(globalThis).includes("undefined"),
            Object.keys(globalThis).includes("Object"));
console.log(delete NaN, delete undefined, delete Infinity);
NaN = 5; undefined = 5; Infinity = 5;
console.log(NaN, undefined, Infinity);
try { Object.defineProperty(globalThis, "NaN", { value: 5 }); }
catch (e) { console.log(e.name, e.message); }
var q = 1;
console.log(delete q, q);
console.log(delete nosuchxyz123);
globalThis.tempXYZ = 7;
console.log(delete tempXYZ, typeof tempXYZ);
