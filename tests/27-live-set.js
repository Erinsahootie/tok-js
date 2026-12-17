// Live-set caps: heavy-page shapes that died at 32k objects /
// linear Map scan before the 256 MiB arena stage.
let a = [];
for (let i = 0; i < 100000; i++) a.push({ x: i, y: i + 1, s: "k" + i });
console.log(a.length, a[99999].x, a[99999].s);
let m = new Map();
for (let i = 0; i < 50000; i++) m.set("key" + i, { v: i });
console.log(m.size, m.get("key49999").v, m.has("key0"), m.has("nope"));
m.delete("key0");
console.log(m.size, m.has("key0"));
let st = new Set();
for (let i = 0; i < 50000; i++) st.add(i);
console.log(st.size, st.has(49999));
let big = [];
for (let i = 0; i < 1000000; i++) big.push(i * 1.5);
console.log(big.length, big[999999]);
let gen = [];
for (let i = 0; i < 200000; i++) gen.push(i % 2 ? "s" + i : i);
console.log(gen.length, gen[199999], gen[199998]);
let deep = { v: 0 };
for (let i = 1; i < 10000; i++) deep = { v: i, next: deep };
let sum = 0;
for (let d = deep; d; d = d.next) sum += d.v;
console.log(sum);
