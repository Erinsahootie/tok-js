// destructuring: object/array rest, defaults, nesting, params, catch
const { a = 5, ...r1 } = { b: 1 };
console.log(a, r1);
const { a: a2 = 5, ...r2 } = { a: 9, b: 1, c: 2 };
console.log(a2, r2);
const { x, ...r3 } = { x: 1 };
console.log(x, r3, Object.keys(r3).length);
const { ...r4 } = { p: 1, q: 2 };
console.log(r4);
const { "a-b": ab, ...r5 } = { "a-b": 1, c: 2 };
console.log(ab, r5);
const src = { keep: 1, drop: 2 };
const { drop, ...r6 } = src;
r6.keep = 99;
console.log(src.keep, r6);
const { n: { b = 5, ...r7 }, ...r8 } = { n: { c: 1 }, d: 2 };
console.log(b, r7, r8);
const { n2: { b: b2, ...r9 } } = { n2: { b: 1, c: 2 } };
console.log(b2, r9);
const [h = 5, ...tail] = [];
console.log(h, tail);
const [h2 = 5, ...tail2] = [undefined, 7, 8];
console.log(h2, tail2);
const [[i1 = 5, ...ir]] = [[undefined, 3]];
console.log(i1, ir);
const { list: [j1 = 5, ...jr] } = { list: [undefined, 4] };
console.log(j1, jr);
let aa, rr;
({ aa = 5, ...rr } = { b: 1 });
console.log(aa, rr);
let aa2, rr2;
({ aa2, ...rr2 } = { aa2: 1, b: 2 });
console.log(aa2, rr2);
let av, rv;
({ a: av = 5, ...rv } = { b: 1 });
console.log(av, rv);
const holder = {};
({ x: holder.x, ...holder.rest } = { x: 1, y: 2 });
console.log(holder);
const key = "gone";
let kv, kr;
({ [key]: kv, ...kr } = { gone: 1, stay: 2 });
console.log(kv, kr);
let la, lr;
[la = 5, ...lr] = [undefined, 2, 3];
console.log(la, lr);
for (const { a = 5, ...fr } of [{ b: 1 }, { a: 2, c: 3 }]) console.log(a, fr);
function f1({ a = 5, ...pr }) { return [a, pr]; }
console.log(f1({ b: 1 }), f1({ a: 2, c: 3 }));
function f2({ a, ...pr } = { a: 1, b: 2 }) { return [a, pr]; }
console.log(f2(), f2({ a: 9, z: 0 }));
function f3([x = 5, ...pr], { y = 6, ...qr }) { return [x, pr, y, qr]; }
console.log(f3([undefined, 1], { w: 2 }));
const f4 = ({ a = 5, ...pr }) => [a, pr];
console.log(f4({ b: 1 }));
function f5({ a, b = a + 1, ...pr }) { return [a, b, pr]; }
console.log(f5({ a: 10, c: 3 }));
try { throw { message: "boom", code: 42 }; }
catch ({ message, ...er }) { console.log(message, er); }
const { ...fromArr } = [10, 20];
console.log(fromArr);
const { ...fromStr } = "ab";
console.log(fromStr);
const { length: slen, ...srest } = "abc";
console.log(slen, srest);
let xx = 0;
const { ["k" + (++xx)]: cv, ...crest } = { k1: 1, z: 2 };
console.log(cv, crest, xx);
function outer() {
  const k = "a";
  function inner() { const { [k]: v, ...r } = { a: 1, b: 2 }; return [v, r]; }
  return inner();
}
console.log(outer());
