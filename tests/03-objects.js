const p = { x: 3, y: 4 };
console.log(p.x, p.y, p.z);
p.z = 5; console.log(p.z);
console.log(Object.keys(p), Object.values(p));
const q = { ...p, w: 9 };
console.log(q);
function Point(x, y) { this.x = x; this.y = y; }
Point.prototype.dist = function() { return Math.sqrt(this.x * this.x + this.y * this.y); };
const pt = new Point(3, 4);
console.log(pt.x, pt.y, pt.dist(), pt instanceof Point, pt instanceof Object);
class Animal {
  constructor(name) { this.name = name; }
  speak() { return this.name + " makes a noise"; }
}
class Dog extends Animal {
  speak() { return this.name + " barks"; }
}
const d = new Dog("Rex");
console.log(d.speak(), d.name, d instanceof Dog, d instanceof Animal);
const arr = [1, 2, 3];
arr.push(4); console.log(arr, arr.length, arr.pop(), arr);
console.log(arr.join("-"), arr.indexOf(2), arr.includes(3), arr.slice(1));
const a2 = [5, 2, 8, 1];
a2.sort((a, b) => a - b); console.log(a2);
a2.reverse(); console.log(a2);
console.log([10, 9, 80].sort());
const nested = { a: { b: { c: 42 } }, list: [1, [2, [3]]] };
console.log(nested.a.b.c, nested.list[1][1][0]);
console.log(JSON.stringify({ a: 1, b: [2, 3], c: "x", d: null, e: true }));
const parsed = JSON.parse('{"x": [1, 2.5, "three"], "y": {"z": false}}');
console.log(parsed.x[1], parsed.x[2], parsed.y.z);
console.log(JSON.stringify([1, "two", null, undefined, true]));
const { x, y } = p;
console.log(x, y);
const [first, second, ...rest] = [10, 20, 30, 40];
console.log(first, second, rest);
let [m, n] = [1, 2]; [m, n] = [n, m]; console.log(m, n);
const counter2 = { n: 0, inc() { this.n++; return this; } };
console.log(counter2.inc().inc().n);
console.log("x" in p, "nope" in p, p.hasOwnProperty("x"));
const merged = Object.assign({}, { a: 1 }, { b: 2 });
console.log(merged);
console.log(Array.isArray(arr), Array.isArray(p), Array.from("abc"));
for (const k in p) console.log(k, p[k]);
for (const v of [7, 8, 9]) console.log(v);
for (const ch of "tok") console.log(ch);
