// using abrupt completions: throw, return, break/continue,
// SuppressedError aggregation, nested scopes, eval.
function r(n, fail) {
  return { [Symbol.dispose]() {
    console.log("d", n);
    if (fail) throw new Error(fail);
  } };
}
// body throw, disposals aggregate in reverse order
try {
  using a = r("a", "d5"), b = r("b", "d6");
  throw new Error("body");
} catch (e) {
  console.log(e.name, e.error.message, e.suppressed.error.message,
    e.suppressed.suppressed.message);
}
// no body error, two disposal errors
try {
  using a = r("a2", "d7"), b = r("b2", "d8");
} catch (e) {
  console.log(e.name, e.error.message, e.suppressed.message);
}
// initializer throw disposes earlier resources
try {
  using a = r("init-a");
  using b = (() => { throw new Error("initfail"); })();
} catch (e) { console.log("init", e.message); }
// return / break / continue through a block in a loop
function f() { using x = r("ret"); return 7; }
console.log("ret", f());
for (let i = 0; i < 3; i++) {
  using x = r("iter" + i);
  if (i === 0) continue;
  if (i === 1) break;
  console.log("unreached");
}
console.log("loopdone");
// nested blocks dispose inner first
{ using a = r("outer"); { using b = r("inner"); } console.log("mid"); }
// switch: nested block in a case
switch (2) {
  case 1: console.log("one"); break;
  case 2: { using x = r("case2"); console.log("two"); } break;
  default: console.log("def");
}
// try/catch/finally interplay
try {
  using x = r("tryx");
  throw new Error("t");
} catch (e) { console.log("caught", e.message); }
finally { console.log("fin"); }
try { using x = r("tryok"); console.log("trybody"); }
catch (e) { console.log("nocatch"); }
// labelled break out of nested loops disposes
outer: for (let i = 0; i < 2; i++) {
  using x = r("lab" + i);
  for (let j = 0; j < 2; j++) { break outer; }
}
console.log("labdone");
// catch binding alongside using in catch block
try { throw 3; } catch (e) { using x = r("catchx"); console.log("catch", e); }
// eval: block using works, top-level using is a SyntaxError,
// completion value survives disposal
console.log("evalcomp", eval("{ using x = r('evalx'); 42; }"));
try { eval("using x = null;"); } catch (e) {
  console.log("evaltop", e.name, e.message);
}
console.log("evalfor", eval("for (using x of [r('evalfor')]) {} 5;"));
// function constructor body
console.log("fnctor", Function("using x = arguments[0]; return 1;")(r("fc")));
// class static block + method + getter
class C {
  static { using x = r("static"); console.log("staticbody"); }
  m() { using x = r("method"); return 2; }
  get g() { using x = r("getter"); return 3; }
}
console.log(new C().m(), new C().g);
console.log("end");
