// Array constructor length validation (Test262
// built-ins/Array): a single numeric argument must be a
// valid uint32 length, else RangeError "Invalid array
// length"; 2^32-1 is valid and sparse (length only here,
// no element materialisation). A single non-number, zero
// or several arguments are elements. Array.of/from, the
// length setter and Reflect.construct share the rules.
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
const MAX = 4294967295;
// invalid single numeric lengths
t("neg", () => new Array(-1).length);
t("neg-frac", () => new Array(-0.5).length);
t("frac", () => new Array(1.5).length);
t("nan", () => new Array(NaN).length);
t("inf", () => new Array(Infinity).length);
t("neg-inf", () => new Array(-Infinity).length);
t("2^32", () => new Array(4294967296).length);
t("max-frac", () => new Array(4294967295.5).length);
t("huge", () => new Array(2 ** 53).length);
t("err-type", () => {
  try { new Array(-1); } catch (e) {
    return [e instanceof RangeError, e instanceof Error];
  }
  return "no throw";
});
t("call-neg", () => Array.call(null, -1).length);
t("apply-neg", () => Array.apply(null, [-1]).length);
t("reflect-neg", () => Reflect.construct(Array, [-1]).length);
t("reflect-frac", () => Reflect.construct(Array, [1.5]).length);
// valid lengths, holes not elements
t("zero", () => [new Array(0).length, 0 in new Array(0)]);
t("neg-zero", () => new Array(-0).length);
t("one", () => { const a = new Array(1);
  return [a.length, 0 in a, a[0]]; });
t("three", () => { const a = Array(3);
  return [a.length, 0 in a, 2 in a, Object.keys(a)]; });
t("max", () => { const a = new Array(MAX);
  return [a.length, 0 in a, a[0], Object.keys(a),
          Array.isArray(a), a instanceof Array]; });
t("max-desc", () =>
  Object.getOwnPropertyDescriptor(new Array(MAX), "length"));
t("max-inspect", () => { console.log(new Array(MAX)); return 1; });
t("max-pop", () => { const a = new Array(MAX);
  return [a.pop(), a.length]; });
t("max-push", () => { const a = new Array(MAX);
  try { a.push(1); } catch (e) {
    return [e.name, e.message, a.length];
  }
  return a.length;
});
t("max-set-shrink-regrow", () => {
  const a = new Array(MAX);
  a[0] = 7; a[5] = 9;
  const keys = Object.keys(a);
  a.length = 2;
  const shrunk = [a.length, a[0], 1 in a];
  a.length = 6;
  return [keys, shrunk, a.length, a[0], 5 in a, a[5]];
});
t("virtual-growth", () => {
  const a = [1];
  a.length = 100000;
  const before = [a.length, 99999 in a, a[99999], Object.keys(a)];
  a[50000] = 5;
  return [before, a[50000], Object.keys(a), a.length];
});
t("shrink-regrow-holes", () => {
  const a = [1, 2, 3];
  a.length = 1; a.length = 3;
  return [a.length, a[0], 1 in a, 2 in a, Object.keys(a)];
});
// elements, not lengths
t("empty", () => Array().length);
t("two", () => Array(1, 2));
t("two-neg", () => Array(-1, -2));
t("string", () => { const a = new Array("3");
  return [a.length, a[0], typeof a[0]]; });
t("null", () => new Array(null));
t("undef", () => { const a = new Array(undefined);
  return [a.length, 0 in a]; });
t("bool", () => new Array(true));
t("bigint", () => { const a = new Array(3n);
  return [a.length, typeof a[0]]; });
t("object", () => { const o = {}; const a = new Array(o);
  return [a.length, a[0] === o]; });
t("symbol", () => new Array(Symbol("s")).length);
t("call-ok", () => Array.call(null, 3).length);
t("apply-ok", () => Array.apply(null, [3]).length);
t("reflect-ok", () => Reflect.construct(Array, [3]).length);
t("reflect-elem", () => Reflect.construct(Array, ["x"]));
t("ctor-meta", () => [Array.length, Array.name]);
// Array.of: arguments are always elements
t("of-neg", () => Array.of(-1));
t("of-frac", () => Array.of(1.5));
t("of-three", () => [Array.of(3).length, Array.of(3)[0]]);
t("of-empty", () => Array.of().length);
// Array.from: array-like length is ToLength, not a
// constructor length (negative/NaN -> 0, fraction truncates)
t("from-like", () => Array.from({ length: 2, 0: "a" }));
t("from-neg", () => Array.from({ length: -1 }).length);
t("from-frac", () =>
  Array.from({ length: 1.9, 0: "a", 1: "b" }));
t("from-nan", () => Array.from({ length: NaN }).length);
t("from-string", () => Array.from("ab"));
t("from-holes", () => Array.from([1, , 3]));
// length setter / defineProperty (test 103 rules, no regress)
t("set-neg", () => { const a = []; a.length = -1; return a.length; });
t("set-frac", () => { const a = []; a.length = 1.5; return a.length; });
t("set-nan", () => { const a = []; a.length = NaN; return a.length; });
t("set-2^32", () => { const a = [];
  a.length = 4294967296; return a.length; });
t("set-max", () => { const a = [1];
  a.length = MAX;
  const grown = [a.length, a[0], 1 in a, Object.keys(a)];
  a.length = 1;
  return [grown, a.length, a[0]];
});
t("define-neg", () => { const a = [];
  Object.defineProperty(a, "length", { value: -1 });
  return a.length; });
t("define-max", () => { const a = [];
  Object.defineProperty(a, "length", { value: MAX });
  return [a.length, Object.keys(a)]; });
// virtual holes behave as holes everywhere else
t("forin-max", () => { const a = new Array(MAX); a[2] = 1;
  const ks = []; for (const k in a) ks.push(k); return ks; });
t("names-max", () => Object.getOwnPropertyNames(new Array(MAX)));
t("hasown-max", () => { const a = new Array(MAX);
  return [a.hasOwnProperty(0), a.hasOwnProperty("length"),
          "0" in a, "length" in a]; });
t("shift-virtual", () => { const a = [1, 2]; a.length = 100000;
  const v = a.shift();
  return [v, a.length, a[0], 1 in a, Object.keys(a)]; });
t("push-virtual", () => { const a = new Array(100000);
  return [a.push(7), a.length, a[100000], 99999 in a]; });
