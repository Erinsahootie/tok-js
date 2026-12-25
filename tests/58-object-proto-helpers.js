// Object.prototype.isPrototypeOf / __defineGetter__ /
// __defineSetter__ / __lookupGetter__ / __lookupSetter__
// (Test262 built-ins/Object/prototype/*, Annex B).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
for (let k of ["isPrototypeOf", "__defineGetter__",
               "__defineSetter__", "__lookupGetter__",
               "__lookupSetter__"]) {
  let f = Object.prototype[k];
  let d = Object.getOwnPropertyDescriptor(Object.prototype, k);
  console.log("desc", k, typeof f, f.name, f.length,
              d.writable, d.enumerable, d.configurable);
}

// isPrototypeOf
function Foo() {}
let foo = new Foo();
t("ipo foo", () => Foo.prototype.isPrototypeOf(foo));
t("ipo obj", () => Object.prototype.isPrototypeOf(foo));
t("ipo array", () => Array.prototype.isPrototypeOf([]));
t("ipo not", () => Array.prototype.isPrototypeOf({}));
t("ipo self", () => Object.prototype.isPrototypeOf(Object.prototype));
t("ipo null arg", () => Object.prototype.isPrototypeOf(null));
t("ipo prim arg", () => Object.prototype.isPrototypeOf(5));
t("ipo fn arg", () => Object.prototype.isPrototypeOf(Array));
t("ipo chain", () => {
  let a = {}, b = Object.create(a), c = Object.create(b);
  return [a.isPrototypeOf(c), b.isPrototypeOf(c),
          c.isPrototypeOf(a)];
});
t("ipo null this", () =>
  Object.prototype.isPrototypeOf.call(null, {}));
t("ipo undef this", () =>
  Object.prototype.isPrototypeOf.call(undefined, {}));

// __defineGetter__/__defineSetter__
t("defget", () => {
  let o = {};
  let r = o.__defineGetter__("x", function () { return 42; });
  let d = Object.getOwnPropertyDescriptor(o, "x");
  return [r === undefined, o.x, typeof d.get, d.set,
          d.enumerable, d.configurable];
});
t("defset", () => {
  let o = {}, seen = 0;
  o.__defineSetter__("x", function (v) { seen = v; });
  o.x = 9;
  let d = Object.getOwnPropertyDescriptor(o, "x");
  return [seen, typeof d.set, d.get, d.enumerable,
          d.configurable];
});
t("defboth", () => {
  let o = {}, v = 1;
  o.__defineGetter__("x", () => v);
  o.__defineSetter__("x", (n) => { v = n; });
  o.x = 5;
  return o.x;
});
t("defget bad", () => ({}).__defineGetter__("x", 42));
t("defset bad", () => ({}).__defineSetter__("x", null));
t("defget null this", () =>
  Object.prototype.__defineGetter__.call(null, "x", () => 1));
t("defget symbol", () => {
  let o = {}, s = Symbol("s");
  o.__defineGetter__(s, () => "sym");
  return o[s];
});

// __lookupGetter__/__lookupSetter__
t("lookup own", () => {
  let g = function () { return 1; };
  let o = {};
  Object.defineProperty(o, "x", { get: g, configurable: true });
  return o.__lookupGetter__("x") === g;
});
t("lookup inherited", () => {
  let o = { get x() { return 1; } };
  let c = Object.create(o);
  return typeof c.__lookupGetter__("x");
});
t("lookup data", () => ({ x: 1 }).__lookupGetter__("x"));
t("lookup missing", () => ({}).__lookupGetter__("nope"));
t("lookup setter", () => {
  let s = function (v) {};
  let o = {};
  Object.defineProperty(o, "x", { set: s, configurable: true });
  return [o.__lookupSetter__("x") === s,
          o.__lookupGetter__("x")];
});
t("lookup null this", () =>
  Object.prototype.__lookupGetter__.call(null, "x"));
console.log("done");
