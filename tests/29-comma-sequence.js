// Comma/sequence operator outside parentheses (google gstatic
// og.js parse gap, 2026-12-18): for-head, statement, return.
let a = 0, b = 0;
for (a = 3, b = 0; b < a; b++, a--) console.log("loop", a, b);
let x = 0;
x = 1, x += 10, console.log("stmt", x);
function f() { return 1, 2, 3; }
console.log("return", f());
let arr = [10, 20, 30];
for (let i = 0, j = 2; i <= j; i++, j--) console.log("pair", arr[i], arr[j]);
let o = { p: 1, q: 2 };
console.log("cond", (a = 5, a > 3) ? "yes" : "no");
switch (x = 7, x) { case 6, 7: console.log("case", x); break; default: console.log("default"); }
console.log("index", arr[(x = 1, x + 1)]);
console.log("template", `${(x = 2, x * 10)}`);
let y;
y = (1, 2), console.log("mixed", y);
try { throw (x = 9, x); } catch (e) { console.log("throw", e); }
// Empty statement as a body (same og.js file): used to trap.
for (let a of [1, 2]);
for (let k in { x: 1 });
for (let i = 0; i < 3; i++);
while (false);
if (true); else console.log("unreachable");
let last = 0;
for (last of [7, 8, 9]);
console.log("empty bodies", last);
