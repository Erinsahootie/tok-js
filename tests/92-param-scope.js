// parameter scope: defaults cannot see body declarations,
// TDZ for later/self parameters, lexical duplicate errors
let x = 1;
function t(n, f) {
  try { console.log(n, JSON.stringify(f())) }
  catch (e) {
    console.log(n, "ERR", e.name, e.message
      .replace(/ at line \d+$/, "")
      .replace(/Cannot access .* before initialization/, "TDZ"))
  }
}
t("bodyLet", () => { function f(a = x) { let x = 2; return a } return f() });
t("bodyVar", () => { function f(a = x) { var x = 2; return a } return f() });
t("bodyFn", () => { function f(a = typeof g) { function g() {} return a } return f() });
t("laterParam", () => { function f(a = b, b = 2) { return a } return f() });
t("selfParam", () => { function f(a = a) { return a } return f() });
t("earlierParam", () => { function f(a = 1, b = a + 1) { return b } return f() });
t("paramShadowOuter", () => { function f(x = x) { return x } return f() });
t("defaultClosureLater", () => { function f(a = () => b, b = 2) { return a() } return f() });
t("defaultClosureBodyLet", () => { function f(a = () => x) { let x = 2; return a() } return f() });
t("bodyVarSameParam", () => { function f(a = 1) { var a; return a } return f() });
t("bodyVarInitParam", () => { function f(a = 1) { var a = 2; return a } return f() });
t("argumentsDefault", () => { function f(a = arguments.length) { return a } return f(9) });
t("patternDefaultLater", () => { function f({ a = b } = {}, b = 2) { return a } return f() });
t("patternDefaultOuter", () => { function f({ a = x } = {}) { let x = 2; return a } return f() });
t("patternSelfLater", () => { function f({ a = b, b } = {}) { return a } return f() });
t("restDefaultScope", () => { function f(a = x, ...r) { let x = 2; return a } return f() });
t("simpleBodyLet", () => { function f(a) { let x = 2; return a + x } return f(1) });
t("defaultAssignParam", () => { function f(a = (b = 5), b) { return [a, b] } return f() });
t("defaultAssignLaterDecl", () => { function f(a = (x = 5)) { let x; return a } return f() });
t("letLet", () => eval("{ let x; let x }"));
t("letVar", () => eval("{ let x; var x }"));
t("varLet", () => eval("var x; let x"));
t("letFn", () => eval("{ let x; function x() {} }"));
t("paramLet", () => eval("function f(a) { let a }"));
t("paramConst", () => eval("function f(a) { const a = 1 }"));
t("patternLet", () => eval("function f({ x }) { let x }"));
t("catchLet", () => eval("try {} catch (e) { let e }"));
t("forLetLet", () => eval("for (let i = 0;;) { let i; break }"));
t("classClass", () => eval("class C {} class C {}"));
t("letClass", () => eval("let C; class C {}"));
t("fnFn", () => eval("function f() {} function f() {} typeof f"));
t("varVar", () => eval("var y = 1; var y = 2; y"));
t("paramFn", () => eval("function f(a) { function a() { return 2 } return a() } f(1)"));
console.log("outer x", x);
