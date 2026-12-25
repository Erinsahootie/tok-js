// for-in: keys deleted before being visited are skipped;
// keys made non-enumerable after start are still visited
// (spec EnumerateObjectProperties).
function run(n, f) { console.log(n, f()); }
run("delete-own", () => { const o = { a: 1, b: 2, c: 3 }; let s = ""; for (const k in o) { s += k; delete o.b; } return s; });
run("delete-proto", () => { const p = { a: 1, b: 2 }; const o = Object.create(p); let s = ""; for (const k in o) { s += k; delete p.b; } return s; });
run("delete-shadowed", () => { const o = Object.create({ a: 1, b: 2 }); o.a = 9; let s = ""; for (const k in o) { s += k; delete o.a; } return s; });
run("make-nonenumerable", () => { const o = { a: 1, b: 2 }; let s = ""; for (const k in o) { s += k; Object.defineProperty(o, "b", { enumerable: false }); } return s; });
run("add-during", () => { const o = { a: 1 }; let s = ""; for (const k in o) { s += k; if (k === "a") o.b = 2; } return s; });
run("array-delete", () => { const a = [10, 20, 30]; let s = ""; for (const k in a) { s += k; delete a[1]; } return s; });
run("order", () => { const o = Object.create({ a: 1, z: 2 }); o.b = 3; o[2] = 4; o[1] = 5; let s = ""; for (const k in o) s += k + ","; return s; });
