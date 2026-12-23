// Spread of a member/computed expression (Reddit SML:
// `[...this._diState.queue]` trapped index-out-of-bounds and
// killed Pluto's renderer; the parser's spread marker
// clobbered the member node's own flag field).
let o = { q: [1, 2] };
o.q.r = [3];
let a = [[9]];
console.log([...o.q].join(","), [...o.q.r][0], [...a[0]][0],
  [0, ...o.q].length, [...o["q"]].join(","));
function f(x, y) { return x + y; }
console.log(f(...o.q));
let p = {};
[...p.rest] = [4, 5];
console.log(p.rest.join(","));
class A {
  constructor() {
    this.q = [];
    this.cb = () => { let e = [...this.q]; console.log("copy", e.length); };
  }
  load(t) { this.q.push([t, "en-US/", { x: 1 }]); setTimeout(this.cb, 25); }
}
let aa = new A();
aa.load(["NI"]);
