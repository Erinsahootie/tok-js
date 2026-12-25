// Compiler helpers (__tokRest etc.) are locked globals and
// generated helper loads bypass user bindings of the same
// name: overwriting, deleting, or shadowing them must not
// break destructuring, iteration, classes, or templates.
// (In Node these names are ordinary globals; the observable
// behaviour below is identical either way.)
globalThis.__tokRest = () => ({ hacked: 1 });
delete globalThis.__tokRest;
const { a, ...rest } = { a: 1, b: 2 };
console.log("rest", JSON.stringify(rest));

{ let __tokRest = () => ({ hacked: 2 });
  const { a, ...r } = { a: 1, b: 2 };
  console.log("shadow-rest", JSON.stringify(r)); }
function f(__tokRest) {
  const { a, ...r } = { a: 1, b: 2 };
  return JSON.stringify(r);
}
console.log("param-rest", f(() => ({ hacked: 3 })));

globalThis.__tokIterInit = null;
globalThis.__tokIterStep = null;
console.log("iter", [...[1, 2, 3]].join(","));
{ let __tokIterInit = null;
  console.log("shadow-iter", [...[4, 5]].join(",")); }
console.log("for-of", (() => {
  let s = ""; for (const x of [1, 2]) s += x; return s;
})());

globalThis.__tokPriv = null;
globalThis.__tokDefine = null;
globalThis.__tokClassExtends = null;
class C { #x = 7; m() { return this.#x; } }
class D extends C { m() { return super.m() + 1; } }
console.log("class", new C().m(), new D().m());

globalThis.__tokTemplate = null;
function tag(s) { return s[0] + "|" + s.raw[0]; }
console.log("template", tag`a\nb`);

globalThis.__tokKeys = null;
globalThis.__tokForInHas = null;
console.log("for-in", (() => {
  const out = []; for (const k in { b: 1, a: 2 }) out.push(k);
  return out.join(",");
})());

globalThis.__tokDestrCheck = null;
try { const { x } = null; } catch (e) {
  console.log("destr-check", e.name);
}
console.log("host-bridges", typeof globalThis.__tokHost,
            typeof globalThis.__tokWasm,
            typeof globalThis.__tokBytes);
