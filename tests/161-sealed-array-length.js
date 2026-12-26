// Round 161 (Test262 Array exotic length): shrinking a
// sealed array cannot delete its non-configurable elements.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("seal shrink sloppy", () => {
  const a = Object.seal([1, 2, 3]);
  a.length = 1;
  return a;
});
t("seal shrink strict", () => {
  "use strict";
  const a = Object.seal([1, 2, 3]);
  a.length = 1;
  return a;
});
t("seal shrink holes", () => {
  const a = Object.seal([1, , ,]);
  a.length = 1;
  return [a.length, a[0]];
});
t("seal grow", () => {
  const a = Object.seal([1, 2]);
  a.length = 4;
  return a.length;
});
t("preventExt shrink", () => {
  const a = Object.preventExtensions([1, 2, 3]);
  a.length = 1;
  return a;
});
t("named non-configurable blocks", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "2", { configurable: false });
  a.length = 1;
  return a;
});
