// Round 116: sloppy-mode this binding (OrdinaryCallBindThis):
// a sloppy function called with null/undefined this gets the
// global object, and a primitive this is boxed with ToObject
// (Number/String/Boolean/Symbol/BigInt wrappers). Strict
// functions keep this exactly as passed; arrows capture the
// already-converted this of their enclosing call.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
function sloppy() { return this; }
function strictFn() { "use strict"; return this; }
function describe(v) {
  return [typeof v, v === globalThis,
          Object.prototype.toString.call(v)];
}
// null/undefined substitution
t("sloppy call null", () => describe(sloppy.call(null)));
t("sloppy call undefined", () => describe(sloppy.call(undefined)));
t("sloppy plain call", () => describe(sloppy()));
t("sloppy apply null", () => describe(sloppy.apply(null, [])));
t("sloppy bind null", () => describe(sloppy.bind(null)()));
t("sloppy Reflect.apply null",
  () => describe(Reflect.apply(sloppy, null, [])));
t("strict call null", () => strictFn.call(null));
t("strict call undefined", () => strictFn.call(undefined));
t("strict plain call", () => strictFn());
// primitive boxing
t("sloppy call number", () => {
  const v = sloppy.call(5);
  return [typeof v, v instanceof Number, v.valueOf(), v + 1];
});
t("sloppy call string", () => {
  const v = sloppy.call("ab");
  return [typeof v, v instanceof String, v.length, v[1],
          v.valueOf(), v.toUpperCase()];
});
t("sloppy call boolean false", () => {
  const v = sloppy.call(false);
  return [typeof v, v instanceof Boolean, v.valueOf(), !!v];
});
t("sloppy call bigint", () => {
  const v = sloppy.call(5n);
  return [typeof v, v instanceof Object, v.valueOf().toString(),
          Object.prototype.toString.call(v)];
});
t("sloppy call symbol", () => {
  const s = Symbol("x");
  const v = sloppy.call(s);
  return [typeof v, v.valueOf() === s,
          Object.prototype.toString.call(v)];
});
t("strict call number", () => [typeof strictFn.call(5),
                               strictFn.call(5)]);
t("strict call string", () => [typeof strictFn.call("ab"),
                               strictFn.call("ab")]);
t("boxing fresh wrapper each call",
  () => sloppy.call(5) !== sloppy.call(5));
t("wrapper mutation persists in call", () => {
  function f() { this.x = 42; return [this.x, typeof this]; }
  return f.call(5);
});
t("object this identity", () => {
  const o = { a: 1 };
  return sloppy.call(o) === o;
});
// methods, getters, setters on primitives
t("method extracted plain call", () => {
  const o = { m: sloppy };
  const m = o.m;
  return [o.m() === o, m() === globalThis];
});
t("getter on String.prototype sloppy", () => {
  Object.defineProperty(String.prototype, "__t116g", {
    get: function () { return [typeof this, this.valueOf()]; },
    configurable: true
  });
  const r = "ab".__t116g;
  delete String.prototype.__t116g;
  return r;
});
t("getter on String.prototype strict", () => {
  Object.defineProperty(String.prototype, "__t116g", {
    get: function () { "use strict"; return typeof this; },
    configurable: true
  });
  const r = "ab".__t116g;
  delete String.prototype.__t116g;
  return r;
});
t("setter on Number.prototype sloppy", () => {
  let seen;
  Object.defineProperty(Number.prototype, "__t116s", {
    set: function (v) { seen = [typeof this, this.valueOf(), v]; },
    configurable: true
  });
  (5).__t116s = 9;
  delete Number.prototype.__t116s;
  return seen;
});
// callback thisArg / undefined this in builtins
t("map thisArg primitive", () =>
  [1].map(function () { return typeof this; }, 5));
t("forEach thisArg null", () => {
  let r;
  [1].forEach(function () { r = this === globalThis; }, null);
  return r;
});
t("find thisArg string", () =>
  [1].find(function () {
    return typeof this === "object" && this.valueOf() === "s";
  }, "s"));
t("sort comparator this global", () => {
  let seen;
  const out = [2, 1].sort(function (a, b) {
    seen = this === globalThis;
    return a - b;
  });
  return [seen, out.join(",")];
});
t("replace callback this global", () =>
  "a".replace("a", function () {
    return this === globalThis ? "yes" : typeof this;
  }));
t("Promise executor this global", () => {
  let r;
  new Promise(function () { r = this === globalThis; });
  return r;
});
// arrows capture the converted this
t("arrow captures boxed this", () => {
  function f() { const g = () => typeof this; return g(); }
  return f.call(5);
});
t("arrow captures global this", () => {
  function f() { const g = () => this === globalThis; return g(); }
  return f.call(null);
});
t("arrow in strict captures primitive", () => {
  function f() {
    "use strict";
    const g = () => typeof this;
    return g();
  }
  return f.call(5);
});
t("nested plain call inside method", () => {
  const o = { m: function () { return sloppy() === globalThis; } };
  return o.m();
});
// bind: target strictness decides, first bound this wins
t("bind strict target primitive", () =>
  typeof strictFn.bind(5)());
t("bind sloppy then call other", () =>
  typeof sloppy.bind(5).call("ab"));
t("double bind first this wins", () =>
  sloppy.bind(5).bind("ab")().valueOf());
// Proxy apply trap sees the raw thisArg; forwarding boxes
t("proxy apply raw thisArg", () => {
  let seen;
  const p = new Proxy(sloppy, {
    apply: function (target, thisArg, args) {
      seen = [typeof thisArg, thisArg];
      return Reflect.apply(target, thisArg, args);
    }
  });
  const r = p.call(5);
  return [seen, typeof r, r.valueOf()];
});
// eval: direct sees converted this, indirect sees global
t("direct eval this boxed", () => {
  function f() { return eval("typeof this"); }
  return f.call(5);
});
t("indirect eval this global", () => {
  function f() { return (0, eval)("this === globalThis"); }
  return f.call(5);
});
// generators / async functions bind this the same way
t("generator sloppy this", () => {
  function* g() { yield typeof this; yield this.valueOf(); }
  return [...g.call(5)];
});
t("generator strict this", () => {
  function* g() { "use strict"; yield typeof this; }
  return [...g.call(5)];
});
async function asyncThis() { return typeof this; }
async function* asyncGenThis() { yield typeof this; }
(async () => {
  console.log("async sloppy this", await asyncThis.call(5));
  console.log("async null this",
    await (async function () {
      return this === globalThis;
    }).call(null));
  let r;
  for await (const v of asyncGenThis.call("s")) r = v;
  console.log("async generator sloppy this", r);
  await Promise.resolve().then(function () {
    console.log("then callback this global",
      this === globalThis);
  });
  queueMicrotask(function () {
    console.log("queueMicrotask this global",
      this === globalThis);
  });
})();
