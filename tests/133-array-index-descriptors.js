// Round 133 (Test262 built-ins/Object/defineProperty +
// Array exotic): per-element descriptors on arrays --
// accessors, non-writable/non-enumerable/non-configurable
// indices, and how methods/keys/JSON/delete/length see them.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("getter", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "0", { get: () => 9 });
  return [a[0], a.slice(), a.map(x => x * 2), [...a],
          JSON.stringify(a), Object.keys(a)];
});
t("getter descriptor", () => {
  const a = [1, 2];
  const get = () => 9;
  Object.defineProperty(a, "0", { get });
  const d = Object.getOwnPropertyDescriptor(a, "0");
  return [d.get === get, d.set, d.enumerable, d.configurable,
          "value" in d, "writable" in d];
});
t("setter", () => {
  const a = [1, 2];
  let seen = 0;
  Object.defineProperty(a, "0", {
    get: () => seen, set: v => { seen = v * 10; }
  });
  a[0] = 5;
  return [seen, a[0], a.join(",")];
});
t("non-writable", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { writable: false });
  a[0] = 9;
  return [a[0], a.slice()];
});
t("non-writable strict", () => {
  "use strict";
  const a = [1, 2];
  Object.defineProperty(a, "0", { writable: false });
  a[0] = 9;
  return a[0];
});
t("non-enumerable", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "1", { enumerable: false });
  return [Object.keys(a), Object.values(a), { ...a },
          a.propertyIsEnumerable(1), a.propertyIsEnumerable(0),
          JSON.stringify(a), a.join(",")];
});
t("non-configurable delete", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { configurable: false });
  return [delete a[0], a[0], a.length];
});
t("non-configurable redefine", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { configurable: false });
  Object.defineProperty(a, "0", { enumerable: false });
  return a[0];
});
t("non-configurable writable-to-false", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { configurable: false });
  Object.defineProperty(a, "0", { writable: false });
  a[0] = 9;
  return a[0];
});
t("define past end", () => {
  const a = [1];
  Object.defineProperty(a, "3", { value: 4, enumerable: true,
                                   writable: true,
                                   configurable: true });
  return [a.length, a[3], 1 in a, 2 in a, Object.keys(a),
          a.join(",")];
});
t("define accessor past end", () => {
  const a = [1];
  Object.defineProperty(a, "2", { get: () => 7,
                                   enumerable: true,
                                   configurable: true });
  return [a.length, a[2], Object.keys(a), [...a]];
});
t("define defaults new index", () => {
  const a = [1];
  Object.defineProperty(a, "1", { value: 2 });
  const d = Object.getOwnPropertyDescriptor(a, "1");
  return [a.length, a[1], d.writable, d.enumerable,
          d.configurable, Object.keys(a)];
});
t("redefine back to data", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { get: () => 9 });
  Object.defineProperty(a, "0", { value: 5, writable: true,
                                   enumerable: true,
                                   configurable: true });
  a[0] = 6;
  return [a[0], a.slice()];
});
t("methods see getter", () => {
  const a = [1, 2, 3];
  let calls = 0;
  Object.defineProperty(a, "1", { get: () => { calls++; return 20; } });
  const out = [a.indexOf(20), a.includes(20), a.at(1),
               a.find(x => x > 10), a.reduce((x, y) => x + y, 0),
               a.filter(x => x > 5), a.concat([4]),
               a.flat(), a.toReversed(), a.with(1, 99)];
  return [out, calls > 0];
});
t("mutating methods non-writable", () => {
  const a = [3, 1, 2];
  Object.defineProperty(a, "0", { writable: false });
  try { a.sort(); return ["sorted", a.slice()]; }
  catch (e) { return ["ERR", e.name, e.message, a.slice()]; }
});
t("fill non-writable", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "1", { writable: false });
  try { a.fill(9); return ["filled", a.slice()]; }
  catch (e) { return ["ERR", e.name, e.message, a.slice()]; }
});
t("reverse accessor", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "0", { get: () => 9,
                                   set: v => { a[2] = v; } });
  try { a.reverse(); return ["reversed", a.slice()]; }
  catch (e) { return ["ERR", e.name, e.message]; }
});
t("pop accessor", () => {
  const a = [1, 2];
  Object.defineProperty(a, "1", { get: () => 9 });
  return [a.pop(), a.length, a.slice()];
});
t("shift getter", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "0", { get: () => 9 });
  return [a.shift(), a.slice(), a.length];
});
t("splice getter", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "1", { get: () => 20 });
  return [a.splice(1, 1), a.slice()];
});
t("length shrink over accessor", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "2", { get: () => 9 });
  a.length = 1;
  return [a.length, a.slice(), 2 in a];
});
t("length shrink non-configurable", () => {
  const a = [1, 2, 3];
  Object.defineProperty(a, "2", { configurable: false });
  try { a.length = 1; return ["shrunk", a.length, a.slice()]; }
  catch (e) {
    return ["ERR", e.name, e.message, a.length, a.slice()];
  }
});
t("freeze with accessor", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { get: () => 9 });
  Object.freeze(a);
  const d = Object.getOwnPropertyDescriptor(a, "0");
  return [Object.isFrozen(a), d.configurable, a[0]];
});
t("seal then redefine accessor", () => {
  const a = [1, 2];
  Object.seal(a);
  Object.defineProperty(a, "0", { get: () => 9 });
  return a[0];
});
t("isFrozen non-writable index", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { writable: false,
                                   configurable: false });
  Object.defineProperty(a, "1", { writable: false,
                                   configurable: false });
  Object.preventExtensions(a);
  return Object.isFrozen(a);
});
t("assign from getter array", () =>
  Object.assign({}, (() => {
    const a = [1, 2];
    Object.defineProperty(a, "0", { get: () => 9 });
    return a;
  })()));
t("entries iterator getter", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { get: () => 9 });
  return [...a.entries()];
});
t("inspect getter array", () => {
  const a = [1, 2];
  Object.defineProperty(a, "0", { get: () => 9 });
  return require("util").inspect(a);
});
t("defineProperty return + Reflect", () => {
  const a = [1, 2];
  const r = Object.defineProperty(a, "0", { get: () => 9 });
  return [r === a,
          Reflect.getOwnPropertyDescriptor(a, "0").enumerable,
          Reflect.defineProperty(a, "1", { writable: false }),
          Reflect.get(a, "0"), Reflect.has(a, "0")];
});
t("typed array accessor define", () => {
  const a = new Uint8Array([1, 2]);
  Object.defineProperty(a, "0", { get: () => 9 });
  return a[0];
});
t("typed array non-writable define", () => {
  const a = new Uint8Array([1, 2]);
  Object.defineProperty(a, "0", { writable: false });
  return a[0];
});
t("typed array value define", () => {
  const a = new Uint8Array([1, 2]);
  Object.defineProperty(a, "0", { value: 9 });
  return a[0];
});
t("typed array define past end", () => {
  const a = new Uint8Array([1, 2]);
  Object.defineProperty(a, "5", { value: 9 });
  return a[5];
});
