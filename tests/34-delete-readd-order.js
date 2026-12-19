// Delete + re-add key order (Merge Conflict differential,
// 2026-12-18): a deleted then re-added string key is a NEW
// insertion at the end, not a revival of its original slot.
let o = { a: 1, b: 2, c: 3 };
delete o.b; o.b = 4;
console.log(Object.keys(o).join(","), Object.values(o).join(","));
console.log(Object.entries(o).map(e => e[0] + "=" + e[1]).join(","));
let seen = [];
for (let k in o) seen.push(k);
console.log(seen.join(","));
console.log(JSON.stringify(o));
console.log(Object.keys({ ...o }).join(","));
console.log(Object.keys(Object.assign({}, o)).join(","));

let m = {};
m.x = 100; m.y = 90;
delete m.x; m.x = 85;
console.log(Object.keys(m).join(","));

// repeated delete/re-add cycles rotate to the end each time
let r = { a: 1, b: 2, c: 3, d: 4 };
delete r.b; r.b = 20;
delete r.a; r.a = 10;
delete r.b; r.b = 21;
console.log(Object.keys(r).join(","), JSON.stringify(r));

// delete without re-add, then re-add via defineProperty
let d = { a: 1, b: 2, c: 3 };
delete d.a;
console.log(Object.keys(d).join(","));
Object.defineProperty(d, "a", { value: 9, enumerable: true, writable: true, configurable: true });
console.log(Object.keys(d).join(","), d.a);

// accessor re-added after delete also goes to the end
let acc = { a: 1, b: 2, c: 3 };
delete acc.b;
Object.defineProperty(acc, "b", { get() { return 7; }, enumerable: true, configurable: true });
console.log(Object.keys(acc).join(","), acc.b);

// integer-like keys stay ascending first regardless of
// delete/re-add; string keys keep insertion order after them
let mix = {};
mix.b = 1; mix[2] = "two"; mix.a = 2; mix[0] = "zero"; mix[10] = "ten"; mix[1] = "one";
console.log(Object.keys(mix).join(","));
delete mix.b; mix.b = 3;
delete mix[1]; mix[1] = "ONE";
console.log(Object.keys(mix).join(","), JSON.stringify(mix));

// symbol keys: after strings, insertion order, re-add to end
let s1 = Symbol("s1"), s2 = Symbol("s2");
let sym = { a: 1 };
sym[s1] = 2; sym.b = 3; sym[s2] = 4;
delete sym[s1]; sym[s1] = 5;
console.log(Reflect.ownKeys(sym).map(k => String(k)).join(","));

// non-enumerable re-add keeps position at end for ownKeys
let ne = { a: 1, b: 2, c: 3 };
delete ne.b;
Object.defineProperty(ne, "b", { value: 8, enumerable: false, writable: true, configurable: true });
console.log(Object.keys(ne).join(","), Object.getOwnPropertyNames(ne).join(","));

// shared-shape sibling is unaffected by the other's delete/re-add
function mk() { return { a: 1, b: 2, c: 3 }; }
let p1 = mk(), p2 = mk();
delete p1.b; p1.b = 4;
console.log(Object.keys(p1).join(","), Object.keys(p2).join(","), p2.b);

// array named props follow the same rule
let arr = [10, 20];
arr.x = 1; arr.y = 2;
delete arr.x; arr.x = 3;
console.log(Object.keys(arr).join(","));
