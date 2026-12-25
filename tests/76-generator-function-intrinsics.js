// %GeneratorFunction% / %AsyncFunction% /
// %AsyncGeneratorFunction% intrinsics: constructor identity,
// prototype chains, own names, callable constructors.
function p(l, f) {
  try { console.log(l, JSON.stringify(f())); }
  catch (e) { console.log(l, "ERR", e.name + ": " + e.message); }
}
const GF = (function* () {}).constructor;
const AF = (async function () {}).constructor;
const AGF = (async function* () {}).constructor;
for (const [n, C] of [["GF", GF], ["AF", AF], ["AGF", AGF]]) {
  p(n, () => [typeof C, C.name, C.length,
    Object.getOwnPropertyNames(C),
    Object.getPrototypeOf(C) === Function,
    Object.getOwnPropertyNames(C.prototype),
    C.prototype.constructor === C]);
  p(n + " proto desc", () => {
    const d = Object.getOwnPropertyDescriptor(C, "prototype");
    return [d.writable, d.enumerable, d.configurable];
  });
}
p("GF.prototype.prototype", () =>
  Object.getOwnPropertyNames(GF.prototype.prototype));
p("GFproto proto desc", () => {
  const d = Object.getOwnPropertyDescriptor(GF.prototype, "prototype");
  return [d.writable, d.enumerable, d.configurable];
});
p("AGF.prototype.prototype", () =>
  Object.getOwnPropertyNames(AGF.prototype.prototype));
function* gfn() { yield 1; }
const g = gfn();
p("gen chain", () => [
  Object.getPrototypeOf(g) === gfn.prototype,
  Object.getPrototypeOf(gfn.prototype) === GF.prototype.prototype,
  Object.getOwnPropertyNames(gfn.prototype),
  g.constructor === GF.prototype,
  g.constructor.name]);
async function* agfn() { yield 2; }
const ag = agfn();
p("asyncgen chain", () => [
  Object.getPrototypeOf(ag) === agfn.prototype,
  Object.getPrototypeOf(agfn.prototype) === AGF.prototype.prototype,
  Object.getOwnPropertyNames(agfn.prototype)]);
p("new GF", () => { const f = new GF("yield 7"); return [f.name, [...f()]]; });
p("GF call", () => [...GF("a", "yield a + 1")(9)]);
p("new AGF", () => { const f = new AGF("yield 4"); return [typeof f, f.name]; });
new AF("return 3")().then(v => console.log("new AF", v));
AF("return 5")().then(v => console.log("AF call", v));
