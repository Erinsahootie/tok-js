// Function.prototype.toString returns verbatim source text
// for user functions, arrows, methods, accessors and classes
// (spec Function.prototype.toString); bound functions and
// builtins keep the [native code] form, as do host-prelude
// functions (URL etc. are implemented in the JS prelude).
function foo(a, b) { return a + b; }
console.log(foo.toString());
console.log(String(foo), "" + foo);
const bar = (x) => x * 2;
console.log(bar.toString());
console.log((x => x + 1).toString(), (() => {}).toString());
console.log((async () => {}).toString(), (async x => x).toString());
function* gen() { yield 1; }
async function af() {}
async function* ag() {}
console.log(gen.toString(), af.toString(), ag.toString());
console.log((function () {}).toString());
console.log((function named() {}).toString());
class C { m() { return 1; } static s() {} get g() { return 2; } }
console.log(C.toString());
console.log(C.prototype.m.toString(), C.s.toString());
console.log(Object.getOwnPropertyDescriptor(C.prototype, "g")
  .get.toString());
class D extends C { constructor() { super(); } #p() {} }
console.log(D.toString());
const o = {
  method() {}, async am() {}, *gm() {}, async *agm() {},
  get prop() { return 1; }, set prop(v) {},
  "str key"() {}, 42() {}, [Symbol.iterator]() {},
};
console.log(o.method.toString(), o.am.toString(), o.gm.toString(),
            o.agm.toString());
console.log(Object.getOwnPropertyDescriptor(o, "prop").get.toString(),
            Object.getOwnPropertyDescriptor(o, "prop").set.toString());
console.log(o["str key"].toString(), o[42].toString(),
            o[Symbol.iterator].toString());
// comments and whitespace inside the span are verbatim
function commented( /*a*/ x ) {
  // body comment
  return x;
}
console.log(commented.toString());
// nested: inner source is its own span
function outer() { return function inner() { return 1; }; }
console.log(outer().toString());
console.log(outer.toString());
// eval-created functions keep their eval source
console.log(eval("(function (x) { return x; })").toString());
// Function constructor: Node anonymous form
console.log(new Function("a", "b", "return a + b").toString());
console.log(new Function("return 1").toString());
console.log(new Function().toString());
const GenFn = Object.getPrototypeOf(function* () {}).constructor;
console.log(new GenFn("a", "yield a").toString());
// bound + builtin + prelude stay native
console.log(foo.bind(null).toString());
console.log(Math.max.toString(), Array.prototype.map.toString());
// (Node shows its own JS source for URL/fetch; tok-js
// prelude functions deliberately keep the native form)
console.log(Function.prototype.toString.call(Math.max));
try {
  Function.prototype.toString.call({});
} catch (e) { console.log(e.name + ": " + e.message); }
console.log(foo.toString === Function.prototype.toString);
