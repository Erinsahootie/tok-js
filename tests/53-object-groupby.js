// Object.groupBy (Test262 built-ins/Object/groupBy): the
// callback result goes through ToPropertyKey, so equal keys
// must land in ONE group however they were produced. Numeric
// keys gave duplicate shape slots (keys ['0','0','1','1'],
// g[0] undefined) because groupBy stringified with toStrAt,
// whose number/dynamic-string results are fresh non-interned
// string ids, while shape slots compare key ids. Symbol keys
// are legal own properties of the null-prototype result
// (Node/spec), not a TypeError.
function show(label, g) {
  console.log(label, JSON.stringify(Object.keys(g)),
              JSON.stringify(g));
}
let g = Object.groupBy([1, 2, 3, 4], x => x % 2);
show("num", g);
console.log("num-get", JSON.stringify(g[0]), JSON.stringify(g[1]),
            JSON.stringify(g["0"]), JSON.stringify(g["1"]));
show("num-order", Object.groupBy([1, 2, 3], x => [2, 10, 1][x - 1]));
show("num-forms", Object.groupBy([1, 2, 3, 4, 5, 6],
  x => [-0, 0, 1.5, 1.5, NaN, Infinity][x - 1]));
show("str", Object.groupBy([1, 2, 3, 4],
  x => x % 2 ? "odd" : "even"));
show("dyn-str", Object.groupBy([1, 2, 3, 4], x => "k" + (x % 2)));
show("bool", Object.groupBy([1, 2, 3, 4], x => x % 2 === 0));
show("null", Object.groupBy([1, 2], () => null));
show("undef", Object.groupBy([1, 2], () => undefined));
show("bigint", Object.groupBy([1, 2, 3, 4], x => BigInt(x % 2)));
show("obj-tostring", Object.groupBy([1, 2, 3, 4],
  x => ({ toString: () => "k" + (x % 2) })));
show("obj-toprim-num", Object.groupBy([1, 2, 3, 4],
  x => ({ [Symbol.toPrimitive]: () => x % 2 })));
let sym = Symbol("s");
let gs = Object.groupBy([1, 2, 3, 4], x => x % 2 ? sym : "a");
console.log("sym", JSON.stringify(Object.keys(gs)),
            Object.getOwnPropertySymbols(gs).map(String).join(","),
            JSON.stringify(gs[sym]), JSON.stringify(gs.a),
            JSON.stringify(gs));
let gs2 = Object.groupBy([1, 2],
  () => ({ [Symbol.toPrimitive]: () => sym }));
console.log("sym-toprim", JSON.stringify(gs2[sym]),
            Object.getOwnPropertySymbols(gs2).length);
console.log("proto", Object.getPrototypeOf(g),
            Object.getPrototypeOf(Object.groupBy([], x => x)));
let d = Object.getOwnPropertyDescriptor(g, "0");
console.log("desc", d.writable, d.enumerable, d.configurable,
            Array.isArray(d.value));
let seen = [];
let gc = Object.groupBy(["a", "b"], function (v, i) {
  seen.push(v + ":" + i + ":" + (this === globalThis));
  return "x";
});
console.log("cb", seen.join(","), JSON.stringify(gc));
show("set-items", Object.groupBy(new Set([1, 2, 3, 4]),
  x => x % 2));
for (let bad of [() => Object.groupBy(null, x => x),
                 () => Object.groupBy([1], null),
                 () => Object.groupBy()]) {
  try { bad(); console.log("bad", "no-throw"); }
  catch (e) { console.log("bad", e.constructor.name); }
}
let m = Map.groupBy([1, 2, 3, 4], x => x % 2);
console.log("map", JSON.stringify(m.get(0)),
            JSON.stringify(m.get(1)), m.size);
