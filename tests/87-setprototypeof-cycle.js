// Cyclic prototype chains throw (Test262
// Object.setPrototypeOf, Object.prototype.__proto__ setter);
// Reflect.setPrototypeOf returns false instead.
function t(n, f) { try { console.log(n, f()); } catch (e) { console.log(n, "ERR", e.name, e.message); } }
t("cycle", () => { const a = {}, b = {}; Object.setPrototypeOf(a, b); Object.setPrototypeOf(b, a); });
t("self", () => { const a = {}; Object.setPrototypeOf(a, a); });
t("proto-cycle", () => { const a = {}, b = {}; a.__proto__ = b; b.__proto__ = a; });
t("reflect-cycle", () => { const a = {}, b = {}; Object.setPrototypeOf(a, b); return Reflect.setPrototypeOf(b, a); });
t("frozen-proto", () => { const a = Object.freeze({}); a.__proto__ = {}; });
t("frozen-set", () => { const a = Object.freeze({}); Object.setPrototypeOf(a, {}); });
t("frozen-reflect", () => Reflect.setPrototypeOf(Object.freeze({}), {}));
t("same-frozen", () => { const a = Object.freeze({}); Object.setPrototypeOf(a, Object.prototype); return "ok"; });
t("null-proto-assign", () => { const a = Object.create(null); const b = {}; a.__proto__ = b; return (a.__proto__ === b) + " " + Object.getPrototypeOf(a); });
t("primitive-proto", () => { const a = {}; a.__proto__ = 5; return Object.getPrototypeOf(a) === Object.prototype; });
t("normal", () => { const a = {}, b = { x: 1 }; Object.setPrototypeOf(a, b); return a.x; });
