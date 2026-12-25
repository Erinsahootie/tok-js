// Proxy trap invariant wording (V8 messages) and the
// invariants themselves: has/deleteProperty on
// non-extensible targets, set accessor-without-setter,
// getOwnPropertyDescriptor/defineProperty descriptor
// compatibility against non-configurable target properties,
// ownKeys extra keys, construct non-object result.
// Source-name-dependent messages ("p is not a function"
// for a non-callable apply trap) are not replicated.
function t(label, fn) {
  try { console.log(label, JSON.stringify(fn())); }
  catch (e) { console.log(label, e.name + ": " + e.message); }
}
const nc = (o, k, v) => {
  Object.defineProperty(o, k, { value: v === undefined ? 1 : v,
    writable: false, configurable: false, enumerable: true });
  return o;
};
t("has nc false", () => "x" in new Proxy(nc({}, "x"), { has: () => false }));
t("has nonext false", () =>
  "x" in new Proxy(Object.preventExtensions({ x: 1 }), { has: () => false }));
t("has nonext absent false", () =>
  "x" in new Proxy(Object.preventExtensions({}), { has: () => false }));
t("delete nc true", () =>
  Reflect.deleteProperty(new Proxy(nc({}, "x"),
    { deleteProperty: () => true }), "x"));
t("delete nonext true", () =>
  Reflect.deleteProperty(new Proxy(Object.preventExtensions({ x: 1 }),
    { deleteProperty: () => true }), "x"));
t("set nc data diff", () =>
  Reflect.set(new Proxy(nc({}, "x"), { set: () => true }), "x", 2));
t("set nc accessor no setter", () => {
  const o = {};
  Object.defineProperty(o, "x", { get: () => 1, configurable: false });
  return Reflect.set(new Proxy(o, { set: () => true }), "x", 2);
});
t("get nc accessor no getter", () => {
  const o = {};
  Object.defineProperty(o, "x", { set: v => {}, configurable: false });
  return new Proxy(o, { get: () => 2 }).x;
});
t("gopd nc undefined", () =>
  Reflect.getOwnPropertyDescriptor(new Proxy(nc({}, "x"),
    { getOwnPropertyDescriptor: () => undefined }), "x"));
t("gopd nonext undefined", () =>
  Reflect.getOwnPropertyDescriptor(
    new Proxy(Object.preventExtensions({ x: 1 }),
      { getOwnPropertyDescriptor: () => undefined }), "x"));
t("gopd absent nonext desc", () =>
  Reflect.getOwnPropertyDescriptor(
    new Proxy(Object.preventExtensions({}),
      { getOwnPropertyDescriptor: () =>
          ({ value: 1, configurable: true }) }), "x"));
t("gopd nc value diff", () =>
  Reflect.getOwnPropertyDescriptor(new Proxy(nc({}, "x"),
    { getOwnPropertyDescriptor: () =>
        ({ value: 2, writable: false, enumerable: true,
           configurable: false }) }), "x"));
t("gopd nc enum diff", () =>
  Reflect.getOwnPropertyDescriptor(new Proxy(nc({}, "x"),
    { getOwnPropertyDescriptor: () =>
        ({ value: 1, writable: false, enumerable: false,
           configurable: false }) }), "x"));
t("gopd nc kind diff", () =>
  Reflect.getOwnPropertyDescriptor(new Proxy(nc({}, "x"),
    { getOwnPropertyDescriptor: () =>
        ({ get: () => 1, enumerable: true, configurable: false }) }), "x"));
t("gopd nc exact", () =>
  Reflect.getOwnPropertyDescriptor(new Proxy(nc({}, "x"),
    { getOwnPropertyDescriptor: () =>
        ({ value: 1, writable: false, enumerable: true,
           configurable: false }) }), "x"));
t("defProp nonext add", () =>
  Reflect.defineProperty(new Proxy(Object.preventExtensions({}),
    { defineProperty: () => true }), "x", { value: 1 }));
t("defProp nc value change", () =>
  Reflect.defineProperty(new Proxy(nc({}, "x"),
    { defineProperty: () => true }), "x", { value: 2 }));
t("defProp nc writable true", () =>
  Reflect.defineProperty(new Proxy(nc({}, "x"),
    { defineProperty: () => true }), "x", { writable: true }));
t("defProp nc config true", () =>
  Reflect.defineProperty(new Proxy(nc({}, "x"),
    { defineProperty: () => true }), "x", { configurable: true }));
t("defProp nc same value", () =>
  Reflect.defineProperty(new Proxy(nc({}, "x"),
    { defineProperty: () => true }), "x", { value: 1 }));
t("ownKeys extra nonext", () =>
  Reflect.ownKeys(new Proxy(Object.preventExtensions({ x: 1 }),
    { ownKeys: () => ["x", "y"] })));
t("ownKeys length extra nonext", () =>
  Reflect.ownKeys(new Proxy(Object.preventExtensions({}),
    { ownKeys: () => ["length"] })));
t("ownKeys missing nonext", () =>
  Reflect.ownKeys(new Proxy(Object.preventExtensions({ x: 1, y: 2 }),
    { ownKeys: () => ["x"] })));
t("construct prim result", () =>
  Reflect.construct(new Proxy(function () {},
    { construct: () => 5 }), []));
t("construct string result", () =>
  Reflect.construct(new Proxy(function () {},
    { construct: () => "hi" }), []));
