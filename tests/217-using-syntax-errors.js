// using syntax errors, probed through eval so the file itself
// parses. Messages asserted where Node and tok-js agree.
const cases = [
  "using x;",
  "using {a} = null;",
  "using let = null;",
  "if (1) using x = null;",
  "lbl: using x = null;",
  "switch (1) { case 1: using x = null; }",
  "await using x = null;",
  "for (using x in {}) {}",
  "for (using x = 1 of []) {}",
  "for (using x;;) {}",
  "for (using x, y of []) {}",
  "{ let x; using x = null; }",
  "{ using x = null; let x; }",
  "{ var x; using x = null; }",
  "function f(x) { using x = null; }",
  "export using x = null;",
  "using x = null; using x = null;",
  "async function f() { await using x; }",
];
for (const src of cases) {
  try { eval(src); console.log("NOERR", src); }
  catch (e) { console.log(e.name, e.message); }
}
try { eval("using in = null;"); } catch (e) {
  console.log("using-in", e.name);
}
// allowed neighbours
console.log(eval("{ using using = null; 1; }"));
console.log(eval("{ using of = null; 2; }"));
console.log(eval("switch (1) { case 1: { using x = null; } } 4;"));
let using = 5;
console.log(eval("using\n+ 1;"));
console.log("end");
