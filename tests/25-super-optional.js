// super, optional chaining/call, native error constructors,
// and the ES2019-2023 builtins added with the Pluto probe (C12).
class A {
  greet() { return "hi"; }
  get x() { return this._x || 1; }
  static s() { return "S" + this.name; }
}
class B extends A {
  greet() { return super.greet() + "!"; }
  m() { return super.x; }
  static s() { return super.s() + "?"; }
}
const b = new B();
b._x = 42;
console.log(b.greet(), b.m(), B.s());
class C extends A {
  constructor() { super(); this.y = 7; }
}
console.log(new C().y, new C() instanceof A);

function f(o) { return o?.missing?.deep; }
console.log(f({}), f(null), f({ missing: { deep: 3 } }));
const q = null;
console.log(q?.a.b.c, q?.a?.b);
const o = { f() { return this.x; }, x: 42 };
console.log(o.f?.(), o.g?.(), o?.f?.(), null?.f?.());
let n = 0;
console.log({}.g?.(n++), n);

console.log(new TypeError("x").name, new TypeError("x") instanceof TypeError,
            new TypeError("x") instanceof Error, new RangeError("y").message,
            new Error("z", { cause: 42 }).cause, typeof SyntaxError);
try { null.x; } catch (e) { console.log(e.name, e instanceof TypeError); }
try { nope; } catch (e) { console.log(e.name, e instanceof ReferenceError); }

console.log([1, 2].flatMap(x => [x, x * 10]).join(","),
            [1, 2, 3, 2].findLast(x => x === 2),
            [1, 2, 3, 2].findLastIndex(x => x === 2),
            [3, 1, 2].toSorted().join(","),
            [1, 2, 3].toReversed().join(","));
console.log(Object.fromEntries([["a", 1], ["b", 2]]).b,
            Object.fromEntries(new Map([["x", 9]])).x,
            Number.isSafeInteger(9007199254740991),
            Number.isSafeInteger(9007199254740992),
            Number.isInteger(1.5));
queueMicrotask(() => console.log("micro"));
console.log("sync");
