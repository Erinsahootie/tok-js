// TDZ names, strict-set failure kinds, JSON circular detail,
// destructure null, primitive receivers, error prototypes.
function t(label, fn) {
  try { console.log(label, "=>", fn()); }
  catch (e) { console.log(label, "ERR", e.constructor.name + ": " + e.message); }
}
t("tdz read", () => eval("x; let x = 1"));
t("tdz self", () => eval("let y = y"));
t("tdz assign", () => eval("z = 1; let z"));
t("tdz closure", () => eval("let f = () => w; f(); let w = 1"));
t("tdz param", () => eval("(function(a = b, b = 1) { return a; })()"));
t("tdz typeof", () => eval("typeof q; let q"));
t("tdz inc", () => eval("r++; let r"));
t("in nonobj", () => "a" in 5);
t("instanceof nonobj", () => ({}) instanceof 5);
t("defineProperty nonconfig", () => {
  const o = {}; Object.defineProperty(o, "a", { value: 1 });
  Object.defineProperty(o, "a", { value: 2 });
});
t("getter only", () => {
  "use strict"; const o = { get a() { return 1; } }; o.a = 2;
});
t("getter only proto", () => {
  "use strict";
  const o = {}; Object.defineProperty(o, "a", { get() { return 1; } });
  Object.create(o).a = 2;
});
t("readonly", () => eval(
  "'use strict'; const o = {}; " +
  "Object.defineProperty(o, 'a', { value: 1 }); o.a = 2"));
t("frozen existing", () => eval(
  "'use strict'; const o = Object.freeze({ a: 1 }); o.a = 2"));
t("frozen add", () => eval(
  "'use strict'; const o = Object.freeze({}); o.b = 2"));
t("preventExtensions add", () => eval(
  "'use strict'; const o = Object.preventExtensions({}); o.x = 1"));
t("frozen array append", () => eval(
  "'use strict'; const a = Object.freeze([1]); a[1] = 2"));
t("map size set", () => eval("'use strict'; new Map().size = 1"));
t("set size set", () => eval("'use strict'; new Set().size = 1"));
t("regexp source set", () => eval("'use strict'; /a/.source = 'b'"));
t("json circular", () => { const o = {}; o.self = o; return JSON.stringify(o); });
t("json circular arr", () => { const a = []; a.push(a); return JSON.stringify(a); });
t("json circular nested", () => {
  const a = { b: {} }; a.b.self = a; return JSON.stringify(a);
});
t("json circular via array", () => {
  const c = {}; c.x = [c]; return JSON.stringify(c);
});
t("destructure null", () => { const { a } = null; return a; });
t("destructure undefined", () => { const { a } = undefined; return a; });
t("destructure renamed null", () => { const { a: b } = null; return b; });
t("destructure rest null", () => { const { ...r } = null; return r; });
t("string index set", () => eval("'use strict'; let s = 'abc'; s[0] = 'x'"));
t("string prop set", () => eval("'use strict'; let s = 'abc'; s.x = 1"));
t("string length set", () => eval("'use strict'; let s = 'abc'; s.length = 1"));
t("number prop set", () => eval("'use strict'; (5).x = 1"));
t("bool prop set", () => eval("'use strict'; true.x = 1"));
t("bigint prop set", () => eval("'use strict'; (5n).x = 1"));
t("symbol prop set", () => eval("'use strict'; Symbol().x = 1"));
t("sloppy string index", () => { let s = "abc"; s[0] = "x"; return s; });
console.log("done");
