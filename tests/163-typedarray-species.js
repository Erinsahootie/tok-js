// Round 163 (Test262 TypedArray species): subarray/slice/
// map/filter construct via constructor[Symbol.species];
// toSorted/toReversed/with return the plain kind.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
class C extends Uint8Array {}
const a = new C([3, 1, 2]);
t("species results", () => [
  a.subarray(1) instanceof C, a.slice(1) instanceof C,
  a.map(x => x) instanceof C, a.filter(() => true) instanceof C]);
t("species values", () => [
  Array.from(a.subarray(1)), Array.from(a.slice(1)),
  Array.from(a.map(x => x * 2)), Array.from(a.filter(x => x > 1))]);
t("non-species results", () => [
  a.toSorted() instanceof C, a.toReversed() instanceof C,
  a.with(0, 9) instanceof C,
  a.toSorted() instanceof Uint8Array]);
t("from/of subclass", () => [
  C.from([1]) instanceof C, C.of(1) instanceof C]);
class D extends Uint8Array {
  static get [Symbol.species]() { return Uint8Array; }
}
t("species override", () => {
  const d = new D([1, 2]);
  return [d.slice() instanceof D, d.slice() instanceof Uint8Array,
    d.subarray(1) instanceof D, d.map(x => x) instanceof D];
});
class E extends Float64Array {}
t("float subclass", () => {
  const e = new E([1.5, 2.5]);
  return [e.slice() instanceof E, e.map(x => x) instanceof E,
    Array.from(e.slice())];
});
