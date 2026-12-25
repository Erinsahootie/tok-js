// function length (params before first default/rest) and
// name inference (NamedEvaluation) + computed method names
// (Test262 built-ins/Function/length, name)
function t(n, f) {
  try { console.log(n, JSON.stringify(f())) }
  catch (e) { console.log(n, "ERR", e.name, e.message) }
}
t("lengths", () => [
  function (a, b) {}.length,
  function (a, ...r) {}.length,
  function (a, b = 1) {}.length,
  function (a = 1, b) {}.length,
  ((a, b) => 0).length,
  ((...r) => 0).length,
  (function* (a, b = 1) {}).length,
  (async function (a, ...r) {}).length,
  function ({ a }, [b]) {}.length,
  function ({ a } = {}, b) {}.length,
  Math.max.length,
]);
class K { constructor(a, b = 1, c) {} }
class K2 {}
class K3 extends K {}
console.log("classLengths", K.length, K2.length, K3.length);
t("boundLength", () => function (a, b, c) {}.bind(null, 1).length);
let f = () => {};
let g = function () {};
let C = class {};
let o = { h: () => {}, i: function () {}, j: class {} };
console.log("names", f.name, g.name, C.name, o.h.name, o.i.name, o.j.name);
let f2; f2 = () => {};
let g2; g2 ||= () => {};
let g3; g3 ??= function () {};
console.log("assignNames", f2.name, g2.name, g3.name);
let o2 = {}; o2.h = () => {};
console.log("memberNoInfer", JSON.stringify(o2.h.name));
function h(cb = () => {}) { return cb.name }
console.log("paramDefault", h());
let { a = () => {} } = {};
let [b = () => {}] = [];
let { c: d = () => {} } = {};
console.log("destrDefault", a.name, b.name, d.name);
let e; ({ e = () => {} } = {});
let i2; [i2 = () => {}] = [];
console.log("destrAssignDefault", e.name, i2.name);
console.log("computedProp", ({ ["x y"]: () => {} })["x y"].name);
let s = Symbol("sym");
console.log("computedSym", ({ [s]: () => {} })[s].name);
console.log("computedNum", ({ [42]: () => {} })[42].name);
let k = "m";
console.log("computedMethod", ({ [k]() {} }).m.name);
let og = { get [k]() { return 1 } };
console.log("computedGetter", Object.getOwnPropertyDescriptor(og, "m").get.name);
let os = { set [k](v) {} };
console.log("computedSetter", Object.getOwnPropertyDescriptor(os, "m").set.name);
class M {
  [k]() {}
  get [k + "2"]() { return 2 }
  static [k + "3"]() {}
  [s]() {}
}
console.log("classComputed", new M().m.name,
  Object.getOwnPropertyDescriptor(M.prototype, "m2").get.name,
  M.m3.name, new M()[s].name);
let named = function inner() { return typeof inner };
console.log("namedExpr", named.name, named());
let outerRef = 123;
let usesOuter = function () { return outerRef };
console.log("anonNoSelf", usesOuter.name, usesOuter());
let empty = [() => {}][0];
console.log("arrayNoInfer", JSON.stringify(empty.name));
let { f3 = () => {} } = { f3: empty };
console.log("defaultNotTaken", JSON.stringify(f3.name));
console.log("methodNames", ({ m() {}, async n() {}, *gen() {} }).m.name,
  ({ async n() {} }).n.name);
