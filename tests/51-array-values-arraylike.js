// Array.prototype.keys/values/entries are generic over
// array-likes. Bing assigns Array.prototype.values onto
// NodeList.prototype; that used to misroute to
// Object.values(undefined) and throw "Cannot convert
// undefined or null to object", breaking document.scripts
// and friends in Pluto (2026-12-24).
const like = { length: 3, 0: "a", 1: "b", 2: "c" };
console.log(Array.prototype.values.call(like).next().value);
console.log([...Array.prototype.values.call(like)].join(","));
console.log([...Array.prototype.keys.call(like)].join(","));
console.log([...Array.prototype.entries.call(like)]
  .map((p) => p.join("=")).join(","));
const proxy = new Proxy({}, {
  get: (t, k) => k === "length" ? 2 : k === "0" ? "x" : "y"
});
console.log([...Array.prototype.values.call(proxy)].join(","));
// Object forms still work, and still throw with no argument.
console.log(Object.values({ a: 1, b: 2 }).join(","));
console.log(Object.keys({ a: 1 }).join(","));
try { Object.values(); console.log("no throw"); }
catch (e) { console.log(e.constructor.name); }
// Map/Set forms still work.
console.log([...new Map([["k", "v"]]).values()].join(","));
console.log([...new Set([1, 2]).values()].join(","));
