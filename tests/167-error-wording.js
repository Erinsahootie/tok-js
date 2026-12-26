// Round 167 (V8/Node error wording): Reflect apply/construct,
// Promise cycle, descriptor, sort comparator messages carry
// the offending value like Node.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
for (const v of [1, "x", {}, [], null, undefined, true, Symbol("s"), 10n])
  t("reflect apply", () => Reflect.apply(v, null, []));
for (const v of [1, "x", {}, [], null, undefined, true, Symbol("s"), 10n])
  t("reflect construct", () => Reflect.construct(v, []));
t("reflect construct newTarget", () =>
  Reflect.construct(class C {}, [], 1));
t("promise cycle", () => {
  let resolve;
  const p = new Promise(r => { resolve = r; });
  const q = p.then(() => q);
  resolve(1);
  return q.catch(e => [e.name, e.message]);
});
for (const v of [null, undefined, 1, "x", true])
  t("descriptor", () => Object.defineProperty({}, "a", v));
t("defineProperties desc", () => Object.defineProperties({}, null));
for (const v of [1, "x", null, {}])
  t("sort comparator", () => [2, 1].sort(v));
t("toSorted comparator", () => [2, 1].toSorted(1));
