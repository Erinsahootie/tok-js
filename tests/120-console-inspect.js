// Node util.inspect defaults via console.log/dir and
// util.format/inspect: depth 2 truncation labels, circular
// <ref *N>/[Circular *N], constructor prefixes, class and
// anonymous function forms, quote choice, $-key quoting,
// %s/%o/%O shapes. Lines kept under Node's 80-column
// breakLength (wrapping not implemented); Error stack
// inspect likewise out of scope.
console.log({ a: { b: { c: { d: 1 } } } });
console.log([1, [2, [3, [4]]]]);
console.log({ a: { b: { c: new Map([[1, 2]]) } } });
console.log({ a: { b: { c: new Set([1]) } } });
console.log({ a: { b: { c: Promise.resolve(1) } } });
console.log(new Map([["k", { a: { b: { c: 1 } } }]]));
console.log({ m: new Map([["k", { a: { b: 1 } }]]) });
console.log(Promise.resolve({ a: { b: { c: 1 } } }));
const circ = { a: 1 }; circ.self = circ;
console.log(circ);
console.log(circ, circ);
const c2 = {}; c2.me = c2; console.log([c2, c2]);
const inner = {}; const outer = { inner }; inner.p = outer;
console.log(outer);
const deep = { a: { b: {} } }; deep.a.b.c = deep;
console.log(deep);
const m = new Map(); m.set(m, m); console.log(m);
const st = new Set(); st.add(st); console.log(st);
const shared = { x: 1 }; console.log({ a: shared, b: shared });
class Foo { constructor() { this.x = 1; } }
class Bar extends Foo {}
console.log(new Foo(), new Bar(), Object.create(Foo.prototype));
console.log(Foo, class {}, function () {}, () => {});
console.log(async function af() {}, function* gf() {});
function Fn() { this.x = 1; } console.log(new Fn());
console.log(Object.create([]), Object.create(null));
const np = Object.create(null); np.self = np; console.log(np);
class M extends Map {} console.log(new M([["k", 1]]));
console.log({ $a: 1, _b: 2, "a$": 3 });
console.log(["it's", 'say "hi"', "both ' and \""]);
console.log({ "a'b": 1, 'a"b': 2 });
console.log(new String("a'b"));
console.dir({ a: { b: { c: 1 } } }, { depth: 0 });
console.dir({ a: { b: { c: 1 } } }, { depth: 1 });
console.dir([1, [2, [3]]], { depth: 0 });
console.log("%s", { a: { b: 1 } });
console.log("%s %s %s", { toString() { return "TS"; } }, 10n, -0);
console.log("%o", circ);
const hid = { a: 1 };
Object.defineProperty(hid, "h", { value: 2 });
console.log("%o %O", hid, hid);
console.log("%O", { a: { b: { c: { d: 1 } } } });
const util = require("util");
console.log(util.inspect({ a: { b: { c: { d: 1 } } } }));
console.log(util.inspect({ a: { b: 1 } }, { depth: 0 }));
console.log(util.inspect(circ));
console.log(util.format("%s", [1, 2]));
