// Round 137 (Test262 language/function-code): rest
// parameter binding patterns -- function f(...[a, b]),
// arrow rest patterns, object rest pattern, defaults and
// nested patterns inside a rest pattern.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("array rest pattern", () => eval(
  "(function (...[a, b]) { return a + b; })(1, 2, 3)"));
t("array rest pattern holes defaults", () => eval(
  "(function (...[a, , c = 9]) { return [a, c]; })(1, 2)"));
t("object rest pattern", () => eval(
  "(function (...{ length }) { return length; })(1, 2, 3)"));
t("arrow array rest pattern", () => eval(
  "((...[a, b]) => a * b)(3, 4)"));
t("arrow object rest pattern", () => eval(
  "((...{ length }) => length)(1, 2)"));
t("nested rest pattern", () => eval(
  "(function (...[[a], { b }]) { return a + b; })([1], { b: 2 })"));
t("rest pattern inner rest", () => eval(
  "(function (...[a, ...rest]) { return [a, rest]; })(1, 2, 3)"));
t("rest pattern with leading params", () => eval(
  "(function (x, ...[a, b]) { return x + a + b; })(10, 1, 2)"));
t("method rest pattern", () => eval(
  "({ m(...[a, b]) { return a + b; } }).m(1, 2)"));
t("generator rest pattern", () => eval(
  "(function* (...[a]) { yield a; })(5).next().value"));
t("async rest pattern", () => {
  eval("(async function (...[a]) { return a; })(5)")
    .then(v => console.log("async-rest-pattern", v));
  return "queued";
});
t("class method rest pattern", () => eval(
  "class A { m(...[a, b]) { return a + b; } } new A().m(1, 2)"));
t("constructor rest pattern", () => eval(
  "class A { constructor(...[a]) { this.a = a; } } new A(7).a"));
t("rest pattern length", () => eval(
  "(function (...[a, b]) {}).length"));
t("rest pattern arguments", () => eval(
  "(function (...[a]) { return arguments.length; })(1, 2, 3)"));
t("rest pattern default referencing earlier", () => eval(
  "(function (x, ...[a = x + 1]) { return a; })(10)"));
t("rest pattern destructure error", () => eval(
  "(function (...[{ a }]) { return a; })(null)"));
t("setter rest pattern invalid", () => eval(
  "({ set x(...[a]) {} })"));
t("rest not last invalid", () => eval(
  "(function (...a, b) {})"));
t("getter with params invalid", () => eval("({ get x(a) { return 1; } })"));
t("setter no params invalid", () => eval("({ set x() {} })"));
t("setter two params invalid", () => eval("({ set x(a, b) {} })"));
t("class getter with params invalid", () =>
  eval("class A { get x(a) { return 1; } }"));
t("class setter rest invalid", () =>
  eval("class A { set x(...a) {} }"));
t("rest default invalid", () => eval("(function (...a = 1) {})"));
t("rest trailing comma invalid", () =>
  eval("(function (...a,) { return a.length; })(1, 2)"));
