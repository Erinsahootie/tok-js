// Elements kinds: packed-double / packed-general / holey-general.
// Holes are absent elements, distinct from present undefined.
function show(a) { console.log(a, a.length); }

// holes vs undefined
let h = [1, , 3];
show(h);
console.log(0 in h, 1 in h, 2 in h, h[1], h.hasOwnProperty(1),
            h.hasOwnProperty(0), "length" in h, "push" in h);
let u = [1, undefined, 3];
show(u);
console.log(1 in u, u.hasOwnProperty(1));
console.log(Object.keys(h), Object.keys(u));
console.log(Object.values(h), Object.entries(h));
console.log(JSON.stringify(h), h.join("-"), [...h]);
let fe = [];
h.forEach((x, i) => fe.push(i + ":" + x));
console.log("forEach", fe);
console.log("map", h.map(x => x * 2));
console.log("filter", h.filter(x => x > 1));
console.log("some/every", h.some(x => x === undefined),
            h.every(x => x !== undefined),
            u.some(x => x === undefined));
console.log("find", h.find(x => x === undefined),
            h.findIndex(x => x === undefined));
console.log("indexOf/includes", h.indexOf(undefined),
            h.includes(undefined), u.indexOf(undefined));
console.log("reduce", h.reduce((p, c) => p + c, 0),
            [, , 5].reduce((p, c) => p + c),
            [1, , 3].reduce((p, c) => p + c));
try { [, ,].reduce((p, c) => p + c); } catch (e) {
  console.log("reduce-empty", e.name);
}
console.log("slice/concat", h.slice(), h.slice(1), h.concat([4]),
            [,].concat([,]));
console.log("flat", [1, [, 2], , [3, ,]].flat());
console.log("spread-obj", { ...h });
let [d0, d1, d2] = h;
console.log("destructure", d0, d1, d2);
for (let x of h) console.log("for-of", x);
for (let k in h) console.log("for-in", k);

// sparse creation / delete / length
let sp = [];
sp[3] = 9;
show(sp);
console.log(Object.keys(sp), 0 in sp);
let del = [1, 2, 3];
console.log(delete del[1], del, 1 in del, del.length);
del[1] = 20;
console.log(del, 1 in del);
let na = new Array(3);
show(na);
console.log(0 in na, na.map(x => 1));
na[1] = 7;
console.log(na, Object.keys(na));
let lg = [1, 2];
lg.length = 4;
console.log(lg, 3 in lg);
lg.length = 1;
console.log(lg);
console.log(delete lg.length, lg.length);
console.log([, ,].length, [1,].length, [,].length);

// kind transitions: number -> string -> hole, values preserved
let tr = [1, 2, 3];
tr.push(4);
console.log(tr, tr.map(x => x + 1));
tr[1] = "two";
console.log(tr, tr[0] + tr[2]);
tr.push(null, true, { x: 5 });
console.log(tr);
delete tr[0];
console.log(tr, 0 in tr);
tr[0] = 100;
console.log(tr);
let tr2 = [];
for (let i = 0; i < 5; i++) tr2.push(i * i);
console.log(tr2, tr2.pop(), tr2.shift(), tr2);
tr2.unshift(9, 8);
console.log(tr2);
tr2.unshift("s");
console.log(tr2);
console.log(tr2.splice(1, 2), tr2);
console.log(tr2.splice(1, 0, 7, 6), tr2);
let tr3 = [3, 1, 2];
console.log(tr3.sort((a, b) => a - b), tr3.reverse());
console.log([10, 9, 80].sort());
console.log([3, undefined, 1, , 2].sort((a, b) => a - b));
console.log([1, 2, 3].fill(9), [1, , 3].fill(0), [1, 2].fill("x"));

// methods on each kind
let dbl = [5, 12, 8, 130, 44];
console.log(dbl.filter(x => x > 10), dbl.find(x => x > 10),
            dbl.findIndex(x => x > 100), dbl.some(x => x > 100),
            dbl.every(x => x > 0), dbl.indexOf(8), dbl.includes(8));
console.log(dbl.join("+"), dbl.slice(1, 3));
console.log(dbl.concat([1]));
let gen = ["a", 1, null, true];
console.log(gen.map(x => typeof x), gen.filter(x => x !== null),
            gen.join("|"), gen.indexOf(null), gen.includes(true));
let objArr = [{ x: 1 }, { x: 2 }, { x: 3 }];
console.log(objArr.map(o => o.x), objArr.reduce((p, o) => p + o.x, 0));
console.log([NaN, 1].indexOf(NaN), [NaN, 1].includes(NaN),
            [0].includes(-0), [-0].indexOf(0));

// thisArg
console.log([1, 2].map(function (x) { return x + this.k; }, { k: 10 }));
console.log([1, 2, 3].filter(function (x) { return x > this.k; },
                              { k: 1 }));

// mutation during iteration
let m1 = [1, 2, 3, 4];
console.log(m1.map((x, i, a) => { if (i === 0) a[2] = "z"; return x; }),
            m1);
let m2 = [1, 2, 3, 4];
console.log(m2.map((x, i, a) => { if (i === 0) delete a[2]; return x; }));
let m3 = [1, 2, 3];
let seen = [];
m3.forEach((x, i, a) => { seen.push(x); a.push(99); });
console.log("push-during", seen, m3.length);
let m4 = [1, 2, 3, 4];
console.log(m4.map((x, i, a) => { if (i === 0) a.length = 2; return x; }));
let m5 = [1, 2, 3, 4];
let seen5 = [];
m5.forEach((x, i, a) => { seen5.push(x); if (i === 0) a.length = 2; });
console.log("shrink-during", seen5);
let m6 = [1, 2, 3];
console.log(m6.reduce((p, c, i, a) => {
  if (i === 1) a[2] = "x";
  return p + c;
}, ""));
let m7 = [1, 2, 3];
console.log(m7.filter((x, i, a) => { if (i === 0) delete a[1]; return true; }));

// prototype pollution: holes and out-of-bounds read through proto
Array.prototype[1] = 99;
let pp = [1, , 3];
console.log("proto", pp[1], 1 in pp, pp.hasOwnProperty(1),
            pp.map(x => x), pp.indexOf(99), pp.join("-"));
let pp2 = [1];
console.log("proto-oob", pp2[1], 1 in pp2);
delete Array.prototype[1];
console.log("proto-clean", pp[1], 1 in pp);

// index names as strings
let sn = [10, 20, 30];
console.log(sn["1"], sn["length"]);
sn["0"] = 11;
console.log(sn, sn[0]);
console.log(delete sn["2"], sn, 2 in sn);

// numeric loop over packed doubles (JIT index load) + transition
function sumArr(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
}
let big = [];
for (let i = 0; i < 1000; i++) big.push(i);
console.log(sumArr(big), sumArr(big));
big[500] = "x";
console.log(typeof big[500], big[499] + big[501]);
let bigH = [1, , 3];
console.log(bigH[0] + bigH[2]);

// GC pressure: many packed arrays churned, survivors intact
let keep = [];
for (let r = 0; r < 200; r++) {
  let a = [];
  for (let i = 0; i < 500; i++) a.push(i + r);
  if (r % 50 === 0) keep.push(a);
  let b = a.map(x => x * 2).filter(x => x % 3 === 0);
  if (r === 199) console.log(b.length, b[0], b[b.length - 1]);
}
console.log(keep.length, keep[1][499], keep[3].reduce((p, c) => p + c, 0));

// Array.from / of-ish / arguments / rest stay correct
console.log(Array.from([1, , 3]), Array.from("ab"),
            Array.from([1, 2], x => x * 3));
function argsFn() { return [arguments.length, arguments[1]]; }
console.log(argsFn(7, 8, 9));
function restFn(a, ...rest) { return rest; }
console.log(restFn(1, 2, 3, 4));
console.log(JSON.parse("[1,2,3]"), JSON.parse("[1,\"a\",null]"));
console.log(Object.assign({}, [1, , 3]), Object.assign([9, 9, 9], [1, , 3]));
console.log([10, 20, 30].at(-1), [10, 20].at(5), [1, , 3].at(1));
console.log([1, 2, 3].reduceRight((p, c) => p - c),
            [1, , 3].reduceRight((p, c) => p + c, 10));
let sh = [1];
sh.push = () => 99;
console.log(sh.push(2), sh.length);
let sh2 = [1];
sh2.push(2);
console.log(sh2);
