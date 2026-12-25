// Array.of / Array.prototype.copyWithin / toLocaleString
// (Test262 built-ins/Array/of, prototype/copyWithin,
// prototype/toLocaleString; Object/Number/String/Boolean
// toLocaleString alongside).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
for (let [o, k] of [[Array, "of"], [Array.prototype, "copyWithin"],
                    [Array.prototype, "toLocaleString"],
                    [Object.prototype, "toLocaleString"],
                    [Number.prototype, "toLocaleString"]]) {
  let f = o[k];
  let d = Object.getOwnPropertyDescriptor(o, k);
  console.log("desc", k, typeof f, f.name, f.length,
              d.writable, d.enumerable, d.configurable);
}
console.log("identity",
  String.prototype.toLocaleString ===
    Object.prototype.toLocaleString,
  Array.prototype.toLocaleString ===
    Object.prototype.toLocaleString,
  Number.prototype.toLocaleString ===
    Object.prototype.toLocaleString);

// Array.of
t("of none", () => Array.of());
t("of nums", () => Array.of(1, 2, 3));
t("of one num", () => Array.of(7));
t("of mixed", () => Array.of("a", null, undefined, [1]));
t("of generic this", () => Array.of.call({}, 1, 2));
t("of null this", () => Array.of.call(null, 1));

// copyWithin
t("cw basic", () => [1, 2, 3, 4, 5].copyWithin(0, 3));
t("cw overlap fwd", () => [1, 2, 3, 4, 5].copyWithin(1, 0, 3));
t("cw overlap back", () => [1, 2, 3, 4, 5].copyWithin(0, 1, 4));
t("cw negative", () => [1, 2, 3, 4, 5].copyWithin(-2, -3, -1));
t("cw clamp", () => [1, 2, 3].copyWithin(10, 0));
t("cw noargs", () => [1, 2, 3].copyWithin());
t("cw holes", () => {
  let a = [1, , 3, 4]; a.copyWithin(0, 2);
  return [a, 0 in a, 1 in a, 2 in a, 3 in a];
});
t("cw hole delete", () => {
  let a = [1, 2, , 4]; a.copyWithin(0, 2);
  return [a, 0 in a, 1 in a];
});
t("cw generic", () => {
  let o = { 0: "a", 1: "b", 2: "c", length: 3 };
  let r = Array.prototype.copyWithin.call(o, 0, 1);
  return [r === o, o];
});
t("cw returns this", () => {
  let a = [1, 2]; return a.copyWithin(0, 1) === a;
});
t("cw null this", () =>
  Array.prototype.copyWithin.call(null, 0, 1));
t("cw strings", () => ["a", "b", "c"].copyWithin(2, 0, 1));

// toLocaleString
t("tls array", () => [1, 2, 3].toLocaleString());
t("tls nulls", () => [1, null, undefined, "x"].toLocaleString());
t("tls nested", () => [[1, 2], [3]].toLocaleString());
t("tls holes", () => [1, , 3].toLocaleString());
t("tls elem", () =>
  [{ toLocaleString: () => "X" }, 1].toLocaleString());
t("tls generic", () =>
  Array.prototype.toLocaleString.call({ 0: 1, 1: null, length: 2 }));
t("tls null this", () =>
  Array.prototype.toLocaleString.call(null));
t("tls object", () => ({}).toLocaleString());
t("tls object custom", () =>
  ({ toString: () => "custom" }).toLocaleString());
t("tls number", () => (1234567.891).toLocaleString());
t("tls number neg", () => (-1234.5).toLocaleString());
t("tls number small", () => (42).toLocaleString());
t("tls number frac", () => (0.5).toLocaleString());
t("tls number nan", () => NaN.toLocaleString());
t("tls number inf", () => Infinity.toLocaleString());
t("tls number -inf", () => (-Infinity).toLocaleString());
t("tls string", () => "hi".toLocaleString());
t("tls bool", () => true.toLocaleString());
console.log("done");
