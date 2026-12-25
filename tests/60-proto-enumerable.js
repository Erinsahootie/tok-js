// Map/Set/Promise/Date/RegExp prototype methods are
// non-enumerable (Test262 built-ins/*/prototype/* descriptor
// checks): Object.keys on the prototypes is empty, methods
// still work, descriptors writable+configurable.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
for (let [name, proto] of [["Map", Map.prototype],
                           ["Set", Set.prototype],
                           ["Promise", Promise.prototype],
                           ["Date", Date.prototype],
                           ["RegExp", RegExp.prototype]])
  console.log("keys", name, JSON.stringify(Object.keys(proto)));

for (let [proto, k] of [[Map.prototype, "get"],
                        [Map.prototype, "set"],
                        [Set.prototype, "add"],
                        [Set.prototype, "union"],
                        [Promise.prototype, "then"],
                        [Promise.prototype, "catch"],
                        [Date.prototype, "getTime"],
                        [Date.prototype, "toISOString"],
                        [RegExp.prototype, "exec"],
                        [RegExp.prototype, "test"]]) {
  let d = Object.getOwnPropertyDescriptor(proto, k);
  console.log("desc", k, typeof d.value, d.writable,
              d.enumerable, d.configurable);
}

t("map works", () => {
  let m = new Map(); m.set("a", 1);
  return [m.get("a"), m.has("a"), m.size];
});
t("set works", () => {
  let s = new Set([1, 2]); s.add(3);
  return [s.has(3), s.size];
});
t("date works", () => new Date(0).getTime());
t("regexp works", () => /a+/.test("caa"));
t("forin map proto", () => {
  let seen = [];
  for (let k in Map.prototype) seen.push(k);
  return seen;
});
t("forin date proto", () => {
  let seen = [];
  for (let k in Date.prototype) seen.push(k);
  return seen;
});
console.log("done");
