// using declarations: block scope, reverse disposal, null skip,
// registration-time method capture, TDZ, assignment error.
function r(n) { return { [Symbol.dispose]() { console.log("d", n); } }; }
{
  using a = r("a"), b = r("b"), c = null, d = undefined;
  console.log("body", typeof a, typeof b);
}
console.log("after");
using top = r("top");
console.log("topbody");
// primitive / missing / non-callable
for (const v of [5, "s", {}, { [Symbol.dispose]: null },
                 { [Symbol.dispose]: 5 }]) {
  try { using x = v; } catch (e) { console.log(e.name, e.message); }
}
// method captured at registration
{
  const o = { [Symbol.dispose]() { console.log("orig"); } };
  using x = o;
  o[Symbol.dispose] = () => console.log("mutated");
}
// getter runs before binding initialised (TDZ), getter error
try {
  using x = { get [Symbol.dispose]() { return x; } };
} catch (e) { console.log("tdz", e.name, e.message); }
try {
  using y = { get [Symbol.dispose]() { throw new Error("getfail"); } };
} catch (e) { console.log("getter", e.message); }
// assignment / update to using binding
{
  using x = r("assign");
  try { x = null; } catch (e) { console.log(e.name, e.message); }
  try { x++; } catch (e) { console.log(e.name, e.message); }
  console.log("still", typeof x);
}
// `using` stays an ordinary identifier
let using = 5;
console.log(using);
using = 6;
console.log(using);
const holder = { using: 7 };
console.log(holder.using);
using: for (let i = 0; i < 3; i++) { if (i === 1) break using; console.log("lbl", i); }
function callUsing() { return "called"; }
let usingFn = callUsing;
console.log(usingFn());
{ using using = r("named-using"); console.log("named"); }
{ using of = r("named-of"); console.log("of", typeof of); }
// self-reference TDZ in initializer, typeof before declaration
try { { using z = z; } } catch (e) { console.log("self", e.name); }
try { { console.log(typeof w); using w = null; } } catch (e) {
  console.log("typeof-tdz", e.name);
}
// closure captures the binding
let read;
{ using x = { v: 9, [Symbol.dispose]() { console.log("d cap"); } };
  read = () => x.v; }
console.log("cap", read());
// Symbol shape
console.log(String(Symbol.dispose), String(Symbol.asyncDispose),
  Symbol.keyFor(Symbol.dispose),
  JSON.stringify(Object.getOwnPropertyDescriptor(Symbol, "dispose")),
  JSON.stringify(Object.getOwnPropertyDescriptor(Symbol, "asyncDispose")));
// helper tampering does not break compiled using
try { globalThis.__tokUsingAdd = null; } catch (e) { console.log("tamper", e.name); }
{ using x = r("aftertamper"); }
console.log("end");
