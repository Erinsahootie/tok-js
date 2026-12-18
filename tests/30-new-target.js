// new.target meta-property (google gstatic og.js RpcError parse
// gap, 2026-12-18), incl. super() forwarding and arrow capture.
function F() { console.log("F", new.target === F); }
new F(); F();
class A { constructor() { this.nt = new.target; console.log("A", new.target.name); } }
class B extends A { constructor() { super(); console.log("B", new.target.name); } }
console.log("B inst", new B().nt === B);
class C extends A {}
console.log("C inst", new C().nt === C);
class E extends Error { constructor(m) { super(m); this.name = "E"; Object.setPrototypeOf(this, new.target.prototype); } }
let e = new E("boom");
console.log("E", e instanceof E, e instanceof Error, e.message, e.name);
function G() { const arrow = () => new.target; console.log("arrow", arrow() === G); }
new G(); G();
console.log("top", typeof new.target);
console.log("reflect", Reflect.construct(A, [], B).nt === B);
function H() { return new.target ? "new" : "call"; }
console.log(H(), new H() instanceof H);
