// Optional chaining: a?.[k] computed links (X bundle parse
// blocker, "property name expected"), optional member calls,
// chain short-circuit through calls, and patch-target scoping
// (a chain inside call args / index / operands ends itself).
let a = null;
let calls = 0;
function k() { calls++; return "b"; }
function arg() { calls++; return 1; }

console.log(a?.b, a?.["b"], a?.[k()], calls);
console.log(a?.b(), a?.["b"](), a?.[k()](), calls);
console.log(a?.b?.(), a?.[k()]?.(), calls);
console.log(a?.b.c, a?.b().c, a?.b?.().c, a?.[k()].c, calls);

const o = { b: { c: 5 }, m() { return this.b.c; },
            "x y": 9, arr: [10, 20] };
console.log(o?.b.c, o?.["b"].c, o?.[k()].c, calls);
console.log(o?.m(), o?.["m"](), o.m?.(), o?.arr?.[1], o?.arr[0]);
console.log(o?.["x y"], o?.missing?.deep, o?.missing?.());
try { o?.missing(); } catch (e) { console.log("throw", e.name); }
try { o.missing?.x; console.log("no throw"); }
catch (e) { console.log("throw", e.name); }
const n = { b: null };
console.log(n?.b?.c, n.b?.c);
try { n?.b.c; } catch (e) { console.log("throw", e.name); }
try { n?.b(); } catch (e) { console.log("throw", e.name); }

let f = null;
console.log(f?.(), f?.(arg()), calls);
f = function (x) { return x + 1; };
console.log(f?.(1), f?.(...[2]));

function id(x) { return { c: x === undefined ? "undef" : x }; }
console.log(id(a?.b).c, id(o?.b.c).c);
console.log(o[a?.b], [a?.b][0], ({ x: a?.b }).x);
console.log(a?.b ?? "fallback", (a?.b || "or"));
console.log(`${a?.b}`, a?.b ? "t" : "f");
let idx = 0;
const holder = { list: [{ v: 1 }, null, { v: 3 }] };
console.log(holder.list[idx++]?.v, holder.list[idx++]?.v,
            holder.list[idx++]?.v, idx);

console.log(delete a?.b, delete a?.[k()], calls);
const d = { x: 1, y: 2 };
console.log(delete d?.x, d.x, delete d?.["y"], d.y);
console.log(delete a?.b.c, delete o?.b.c, o.b.c);

class C {
  #p = 41;
  getP() { return this.#p; }
  maybe() { return null; }
}
const c = new C();
console.log(c?.getP(), c?.maybe()?.x, a?.getP?.());

let deep = { a: { b: { c: { d: 7 } } } };
console.log(deep?.a?.b?.c?.d, deep?.a?.x?.c?.d);
deep = null;
console.log(deep?.a.b.c.d);
console.log(o?.m?.call(o), o?.m.call(o));
// >1024-link chain: optPatchPos was 1024 unchecked (trap)
console.log(eval("const a={}; a" + "?.b".repeat(1100)));
console.log(eval("const a={b:{c:1}}; a?.b?.c"));
