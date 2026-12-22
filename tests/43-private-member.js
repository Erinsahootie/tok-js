// Private members (X startup-vendor blank page, 2026-12-22):
// `this.#a.promise` compiled the hidden var name id packed in
// the private node's nC as if it were a computed-index AST
// node (the a[b].c fast path), dying "internal: bad
// expression" or silently emitting garbage bytecode. Private
// field/getter callees and optional private calls fell into
// the same computed-member branch. ASI private fields after
// a field without a semicolon were never registered by the
// class pre-scan (prev-token boundary list), trapping on
// pPrivVar[-1].
class A {
  #a = { promise: 42 };
  #f = function () { return this.x; };
  x = 7;
  get p() { return this.#a.promise; }
  callF() { return this.#f(); }
  optF() { return this.#f?.(); }
  #m() { return this.x + 1; }
  optM() { return this.#m?.(); }
  chain() { return this.#a.promise + 1; }
  get #g() { return function () { return this.x + 2; }; }
  callG() { return this.#g(); }
  static #s = function () { return 9; };
  static callS() { return this.#s(); }
}
const a = new A();
console.log(a.p, a.callF(), a.optF(), a.optM(), a.chain(), a.callG(), A.callS());

class B { #a = 1
#b = 2
get sum() { return this.#a + this.#b; } }
console.log(new B().sum);
class C { x = 1
#y = 3
get v() { return this.x + this.#y; } }
console.log(new C().v);
class D { #p
#q = 4
get v() { return this.#q; } }
console.log(new D().v);
// #name in obj and obj.#name uses inside field initializers
// must not register as declarations
class E { #a = 5
has = #a in this
get v() { return this.#a; } }
const e = new E();
console.log(e.has, e.v);
