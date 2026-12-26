// Round 168: Error.stack is a lazy V8-style accessor (name/
// message/prepareStackTrace before first access count, then
// cached; assignment sticks) and private-brand TypeErrors
// name the member/class like Node.
class E extends Error {
  constructor(m) { super(m); this.name = "MyError"; }
}
console.log(new E("x").stack.split("\n")[0]);
const e = new Error("y");
e.name = "Renamed";
console.log(e.stack.split("\n")[0]);
const desc = Object.getOwnPropertyDescriptor(e, "stack");
console.log(desc.enumerable, desc.configurable, typeof desc.get,
  typeof desc.set);
e.name = "Again";
console.log(e.stack.split("\n")[0]);
e.stack = "custom";
console.log(e.stack);
const h = new Error("w");
Error.prepareStackTrace = (err, frames) =>
  "LATE " + err.message + " " + (frames.length > 0);
console.log(h.stack);
Error.prepareStackTrace = undefined;
console.log(new Error("v").stack.split("\n")[0]);
const cap = {};
Error.captureStackTrace(cap);
cap.name = "Cap";
console.log(cap.stack.split("\n")[0]);

class C {
  #x = 1; #m() { return 2; }
  get #g() { return 3; } set #s(v) {}
  static #sx = 1; static #sm() {}
  static get #sg() { return 1; }
  static read(o) { return o.#x; }
  static write(o) { o.#x = 2; }
  static call(o) { return o.#m(); }
  static getg(o) { return o.#g; }
  static sets(o) { o.#s = 1; }
  static readsx(o) { return o.#sx; }
  static writesx(o) { o.#sx = 2; }
  static callsm(o) { return o.#sm(); }
  static getsg(o) { return o.#sg; }
  static wm(o) { o.#m = 1; }
  static wsm(o) { o.#sm = 1; }
}
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (err) { console.log(label, "ERR", err.name, err.message); }
}
t("read wrong", () => C.read({}));
t("write wrong", () => C.write({}));
t("call wrong", () => C.call({}));
t("get wrong", () => C.getg({}));
t("set wrong", () => C.sets({}));
t("static read wrong", () => C.readsx({}));
t("static write wrong", () => C.writesx({}));
t("static call wrong", () => C.callsm({}));
t("static get wrong", () => C.getsg({}));
t("read primitive", () => C.read(1));
t("write method own", () => C.wm(new C));
t("write method wrong", () => C.wm({}));
t("write static method own", () => C.wsm(C));
t("ok", () => [C.read(new C), C.call(new C), C.getg(new C)]);
const A = class { #m() {} static call(o) { return o.#m(); } };
t("anon class", () => A.call({}));
class D { get #g() { return 1; } static s(o) { o.#g = 1; } }
t("getter only", () => D.s(new D));
