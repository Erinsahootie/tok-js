// Array.prototype.flat/flatMap depth semantics
// (Test262 built-ins/Array/prototype/flat + flatMap):
// depth is ToIntegerOrInfinity (NaN/negative -> 0,
// Infinity unbounded), flatMap flattens exactly one level,
// both are generic over array-likes and throw on a
// null/undefined receiver.
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
t("flat0", () => [1, [2]].flat(0));
t("flat1", () => [1, [2, [3]]].flat(1));
t("flat2", () => [1, [2, [3]]].flat(2));
t("flat-default", () => [1, [2, [3]]].flat());
t("flat-undef", () => [1, [2, [3]]].flat(undefined));
t("flatInf", () => [1, [2, [3, [4]]]].flat(Infinity));
t("flat-null-depth", () => [1, [2]].flat(null));
t("flat-neg", () => [1, [2]].flat(-1));
t("flat-NaN", () => [1, [2]].flat(NaN));
t("flat-string-depth", () => [1, [2]].flat("1"));
t("flat-frac-depth", () => [1, [2, [3]]].flat(1.9));
t("flat-valueOf-depth", () =>
  [1, [2, [3]]].flat({ valueOf() { return 2; } }));
t("flat-holes", () => [1, , [2, , 3]].flat());
t("flat-arraylike", () =>
  [].flat.call({ length: 2, 0: [1, 2], 1: 3 }));
t("flat-string-this", () => [].flat.call("ab"));
t("flat-null-this", () => [].flat.call(null));
t("flat-undef-this", () => [].flat.call(undefined));
t("flat-proto-elem", () => {
  const a = []; a.length = 1;
  Array.prototype[0] = [7];
  try { return a.flat(); } finally { delete Array.prototype[0]; }
});
t("flat-cycle", () => {
  const a = [1]; a.push(a);
  try { return a.flat(Infinity).length; }
  catch (e) { return e.name; }
});
t("flat-deep", () => {
  let a = [1]; for (let i = 0; i < 1000; i++) a = [a];
  return a.flat(Infinity);
});
t("flatMap-nested", () => [1].flatMap(x => [[x]]));
t("flatMap-basic", () => [1, 2].flatMap(x => [x, x]));
t("flatMap-nonarray", () => [1, 2].flatMap(x => x * 2));
t("flatMap-holes", () => [1, , 3].flatMap(x => [x]));
t("flatMap-arraylike", () =>
  [].flatMap.call({ length: 2, 0: 1, 1: 2 }, x => [x, x]));
t("flatMap-thisArg", () =>
  [1].flatMap(function (x) { return [x + this.v]; }, { v: 10 }));
t("flatMap-null-this", () => [].flatMap.call(null, x => x));
t("flatMap-bad-callback", () => {
  try { return [1].flatMap(null); } catch (e) { return e.name; }
});
