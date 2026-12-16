// GC stress: survival of live graphs across many collections while
// short-lived allocation churns through every pool (objects, values,
// strings, cells, envs, prop/element/double regions). Differential
// vs Node: only observable behaviour is printed, never GC internals.
// WeakMap/WeakSet are documented as retaining entries until deleted
// (no ephemeron GC, no FinalizationRegistry); keys are held here so
// Node and tok-js must agree.
function churn(n) {
  let s = 0;
  for (let i = 0; i < n; i++) {
    let o = { x: i, y: i * 2, z: "s" + (i % 100), a: [i, i + 1] };
    s += o.x % 7;
  }
  return s;
}
console.log("churn", churn(200000));

// deep graph survival
let head = null;
for (let i = 9999; i >= 0; i--) head = { v: i, next: head };
churn(200000);
let sum = 0, depth = 0;
for (let n = head; n !== null; n = n.next) { sum += n.v; depth++; }
console.log("deep", depth, sum, head.next.next.v);

// cycles
let a = { name: "a" }, b = { name: "b" }, c = { name: "c" };
a.self = a; b.other = c; c.other = b; a.b = b;
churn(100000);
console.log("cycle", a.self === a, a.b.other.other === b, a.b.other.name);

// closures capturing cells and objects
function counter(start) { let n = start; return () => ++n; }
let counters = [];
for (let i = 0; i < 100; i++) counters.push(counter(i * 10));
let box = { total: 0 };
let addToBox = (v) => { box.total += v; return box.total; };
let fns = [];
for (let i = 0; i < 50; i++) { let j = i; fns.push(() => j * j); }
churn(200000);
let csum = 0;
for (let i = 0; i < 100; i++) csum += counters[i]() + counters[i]();
let fsum = 0;
for (let i = 0; i < 50; i++) fsum += fns[i]();
console.log("closures", csum, fsum, addToBox(5), addToBox(7));

// Map/Set/WeakMap/WeakSet roots
let m = new Map(), st = new Set(), wm = new WeakMap(), ws = new WeakSet();
let keys = [];
for (let i = 0; i < 200; i++) {
  let k = { id: i };
  keys.push(k);
  m.set(k, { val: i * 3 });
  st.add(k);
  wm.set(k, "w" + i);
  ws.add(k);
}
m.set("plain", [1, 2, 3]);
churn(200000);
let msum = 0;
for (let i = 0; i < 200; i++) msum += m.get(keys[i]).val;
console.log("mapset", m.size, st.size, msum, m.get("plain").join(","),
            wm.get(keys[42]), ws.has(keys[7]), st.has(keys[199]));

// Promise roots: handlers and captured objects survive churn, then run
let captured = { tag: "cap", n: 0 };
let resolveIt;
let p = new Promise((res) => { resolveIt = res; });
let chain = p.then((v) => { captured.n += v; return captured; })
             .then((o) => o.tag + ":" + o.n);
churn(100000);
resolveIt(21);
chain.then((s) => console.log("promise", s));
Promise.all([Promise.resolve({ v: 1 }), Promise.resolve({ v: 2 })])
  .then((arr) => console.log("promise-all", arr[0].v + arr[1].v));

// RegExp roots incl. lastIndex state
let re = /a(\d+)/g;
let text = "a1 a22 a333";
let first = re.exec(text);
churn(100000);
let second = re.exec(text);
console.log("regexp", first[1], second[1], re.lastIndex, "x9y".match(/\d/)[0]);

// many kept objects with strings/arrays, verified after churn
let keep = [];
for (let i = 0; i < 1000; i++) {
  keep.push({ i: i, s: "keep-" + i, arr: [i, i * i], nested: { ok: i % 2 === 0 } });
}
churn(300000);
let ksum = 0, kstr = 0;
for (let i = 0; i < 1000; i++) {
  ksum += keep[i].arr[1];
  if (keep[i].s === "keep-" + i && keep[i].nested.ok === (i % 2 === 0)) kstr++;
}
console.log("keep", ksum, kstr, keep[999].s);

// string survival: ropes and flat strings
let rope = "";
for (let i = 0; i < 200; i++) rope += "abcdefghij";
let flat = "prefix-" + 12345 + "-suffix";
churn(100000);
console.log("strings", rope.length, rope.slice(0, 10), rope.slice(1990), flat);

// array kinds under GC: packed-double, general, holey
let dbl = [];
for (let i = 0; i < 50000; i++) dbl.push(i * 0.5);
let gen = [];
for (let i = 0; i < 1000; i++) gen.push({ v: i });
let holey = [1, , 3];
holey[10] = 11;
churn(100000);
let dsum = 0;
for (let i = 0; i < dbl.length; i++) dsum += dbl[i];
let gsum = 0;
for (let i = 0; i < gen.length; i++) gsum += gen[i].v;
console.log("arrays", dsum, gsum, holey.length, 1 in holey, holey[10]);

// literal shapes: duplicates, spread/computed fallback, widening,
// delete/re-add, and a polymorphic add-property site
let dup = { x: 1, y: 2, x: 3 };
let spread = { ...dup, w: 5 };
let dynKey = "dyn";
let dyn = { [dynKey]: 4 };
let wide = [1, "two", 3];
let del = { q: 1 };
delete del.q;
del.q = 2;
function addX(o, v) { o.x = v; return o; }
let poly = [];
for (let i = 0; i < 1000; i++) {
  if (i % 3 === 0) poly.push(addX({}, i));
  else if (i % 3 === 1) poly.push(addX({ a: i }, i));
  else poly.push(addX({ a: i, b: i }, i));
}
churn(100000);
let psum = 0;
for (let i = 0; i < 1000; i++) psum += poly[i].x;
console.log("literals", dup.x, Object.keys(dup).join(","), spread.x, spread.w,
            dyn.dyn, wide.join(","), del.q, psum);

// assignment-site semantics that must not be fast-pathed wrongly
let mm = new Map();
mm.size = 5;
let arr2 = [1, 2, 3];
arr2.length = 2;
function Point(x, y) { this.x = x; this.y = y; }
let pts = [];
for (let i = 0; i < 10000; i++) pts.push(new Point(i, i * 2));
churn(100000);
console.log("sites", mm.size, arr2.length, pts[9999].x, pts[9999].y);

// epoch wrap: force >255 collections via element-region pressure
// (each large holey array forces a collection before it can allocate)
// while a kept graph must survive every one
let survivor = { x: 41, s: "alive", a: [1, 2, 3], inner: { deep: [9, 8] } };
for (let i = 0; i < 300; i++) {
  let big = [0];
  big.length = 100000;
  big[99999] = i;
  if (i === 299) console.log("wrap-last", big[99999]);
}
console.log("survivor", survivor.x, survivor.s, survivor.a.join(","),
            survivor.inner.deep.join(","));
console.log("done");
