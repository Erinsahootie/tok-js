// Round 138 (Test262 built-ins/Function): Function.prototype
// is itself callable, apply argument-list validation, and
// the primitive wrapper prototypes carry their internal
// slots (Boolean/Number/String.prototype valueOf/toString).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("Function.prototype callable", () => Function.prototype());
t("Function.prototype call", () =>
  Function.prototype.call({ x: 1 }));
t("Function.prototype apply", () =>
  Function.prototype.apply(null, [1, 2]));
t("Function.prototype bind", () =>
  typeof Function.prototype.bind(null));
t("Function.prototype length name", () =>
  [Function.prototype.length, Function.prototype.name]);
t("apply primitive args", () =>
  Math.max.apply(null, 5));
t("apply string args", () =>
  Math.max.apply(null, "ab"));
t("apply null args", () => Math.max.apply(null, null));
t("apply undefined args", () => Math.max.apply(null, undefined));
t("apply array-like", () =>
  Math.max.apply(null, { 0: 3, 1: 9, length: 2 }));
t("apply arguments object", () =>
  function () { return Math.max.apply(null, arguments); }(3, 9));
t("call on non-function", () =>
  Function.prototype.call.call(42));
t("apply on non-function", () =>
  Function.prototype.apply.call(42, null, []));
t("bind on non-function", () =>
  Function.prototype.bind.call(42, null));
t("Boolean.prototype valueOf", () => Boolean.prototype.valueOf());
t("Boolean.prototype toString", () => Boolean.prototype.toString());
t("Number.prototype valueOf", () => Number.prototype.valueOf());
t("Number.prototype toString", () => Number.prototype.toString());
t("String.prototype valueOf", () => String.prototype.valueOf());
t("String.prototype toString", () => String.prototype.toString());
t("Symbol.prototype valueOf", () => Symbol.prototype.valueOf());
t("BigInt.prototype valueOf", () => BigInt.prototype.valueOf());
t("Date.prototype valueOf", () => Date.prototype.valueOf());
t("RegExp.prototype toString", () => RegExp.prototype.toString());
t("Error.prototype toString", () => Error.prototype.toString());
t("Object.prototype toString on Function.prototype", () =>
  Object.prototype.toString.call(Function.prototype));
t("typeof Function.prototype", () => typeof Function.prototype);
t("Function.prototype prototype prop", () =>
  "prototype" in Function.prototype);
t("bound Function.prototype", () => {
  const b = Function.prototype.bind(null);
  return [b(), b.name, b.length];
});
t("apply getter length", () => {
  let calls = 0;
  const args = { 0: 5, get length() { calls++; return 1; } };
  return [Math.max.apply(null, args), calls];
});
t("apply length too large", () =>
  Math.max.apply(null, { length: 2 ** 32 }));
