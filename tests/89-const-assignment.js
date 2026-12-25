// const / immutable binding assignment (Test262 language
// statements const, for-of/for-in const, class name binding,
// named function expression name binding)
function t(n, f) {
  try { console.log(n, JSON.stringify(f())) }
  catch (e) { console.log(n, "ERR", e.name, e.message) }
}
const x = 1;
t("assign", () => { x = 2; return x });
t("compound", () => { x += 1; return x });
t("inc", () => { x++; return x });
t("preInc", () => { ++x; return x });
t("logicalKeep", () => x ||= 2);
t("logicalAssign", () => { x &&= 2; return x });
t("valueKept", () => x);
const { a, b = 2 } = { a: 1 };
const [c, ...d] = [3, 4, 5];
console.log("destr", a, b, c, d);
t("destrAssign", () => { a = 9; return a });
t("destrPatternAssign", () => { [c] = [9]; return c });
t("destrObjAssign", () => { ({ a } = { a: 9 }); return a });
for (const v of [10, 20]) {
  t("forOf", () => { v++; return v });
}
for (const k in { p: 1 }) {
  t("forIn", () => { k = "q"; return k });
}
for (const [m] of [[7]]) {
  t("forOfPattern", () => { m = 8; return m });
}
t("forClassic", () => {
  let n = 0;
  for (const i = 0; i < 3; i++) n++;
  return n;
});
function outer() {
  const q = 1;
  return () => { q = 2; return q };
}
t("captured", () => outer()());
function outer2() {
  const q = 1;
  return () => () => { q++; return q };
}
t("capturedTransitive", () => outer2()()());
t("evalOuter", () => { const e = 1; return eval("e = 2") });
t("evalOwn", () => eval("const e2 = 1; e2 = 2"));
t("evalRead", () => { const e3 = 5; return eval("e3 + 1") });
let mutable = 1;
mutable = 2; mutable++; ++mutable; mutable += 3;
console.log("mutable", mutable);
for (let i = 0; i < 2; i++) console.log("letLoop", i);
class C {
  static m() { try { C = 1 } catch (e) { return e.message } return "ok" }
  n() { try { C = 1 } catch (e) { return e.message } return "ok" }
}
console.log("classInner", C.m(), new C().n());
C = 2;
console.log("classOuterMutable", C);
let D = class E {
  static m() { try { E = 1 } catch (e) { return e.message } return "ok" }
};
console.log("classExprInner", D.m(), typeof E);
let f = function g() { return g = 5 };
console.log("fnExprSloppy", f(), typeof f);
let h = function g() { "use strict"; return g = 5 };
t("fnExprStrict", () => h());
let f2 = function g() { return g++ };
console.log("fnExprIncSloppyType", typeof f2());
switch (1) {
  case 1: {
    const s = 3;
    t("switchConst", () => { s = 4; return s });
    break;
  }
}
{
  const blk = 1;
  t("blockConst", () => { blk = 2; return blk });
  let blk2 = 1;
  blk2 = 2;
  console.log("blockLet", blk2);
}
// postfix ++/-- result is ToNumeric(old), valueOf runs once
let px = { valueOf() { console.log("valueOf"); return 7 } };
console.log("postObj", px++, px);
let ps = "5";
console.log("postStr", ps++, ps, typeof ps);
let pb = 5n;
console.log("postBig", pb++, pb);
let pz = -0;
console.log("postNegZero", 1 / pz++, 1 / pz);
let po = { n: { valueOf: () => 3 } };
console.log("postMember", po.n++, po.n);
let pa = ["4"];
console.log("postIndex", pa[0]++, pa[0]);
