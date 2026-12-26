// Round 160 (Test262 Object.assign): Set with Throw=true --
// non-writable / non-extensible targets throw, earlier keys
// stay assigned, later keys are not reached.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("non-writable", () => {
  const target = {};
  Object.defineProperty(target, "b", { value: 0, writable: false });
  try { Object.assign(target, { a: 1, b: 2, c: 3 }); }
  catch (e) { return [e.name, e.message, target]; }
  return target;
});
t("non-extensible", () => {
  const target = Object.preventExtensions({ a: 1 });
  try { Object.assign(target, { b: 2 }); }
  catch (e) { return [e.name, e.message, target]; }
  return target;
});
t("frozen", () => {
  const target = Object.freeze({ a: 1 });
  try { Object.assign(target, { a: 2 }); }
  catch (e) { return [e.name, e.message, target]; }
  return target;
});
t("getter only", () => {
  const target = { get x() { return 1; } };
  try { Object.assign(target, { x: 2 }); }
  catch (e) { return [e.name, e.message, target.x]; }
  return target.x;
});
t("string source frozen index", () => {
  const target = Object.freeze([9, 9]);
  try { Object.assign(target, "ab"); }
  catch (e) { return [e.name, e.message, target]; }
  return target;
});
t("normal still works", () =>
  Object.assign({}, { a: 1 }, null, undefined, { b: 2 }));
