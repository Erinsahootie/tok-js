// Array.prototype.with / toSpliced (Test262
// built-ins/Array/prototype/with and .../toSpliced, ES2023
// change-array-by-copy): generic over array-likes, result is
// always a plain dense Array (species not consulted, holes
// become undefined), receiver never mutated. with throws
// RangeError out of bounds; toSpliced clamps start/deleteCount.
function show(label, f) {
  try {
    let r = f();
    console.log(label, JSON.stringify(r),
                Array.isArray(r) ? Object.keys(r).join(",") : "");
  } catch (e) {
    console.log(label, e.constructor.name, e.message);
  }
}
// with: basics + index conversion
show("with", () => [1, 2, 3].with(1, 9));
show("with-neg", () => [1, 2, 3].with(-1, 9));
show("with-neg-first", () => [1, 2, 3].with(-3, 9));
show("with-frac", () => [1, 2, 3].with(1.9, 9));
show("with-neg-frac", () => [1, 2, 3].with(-1.9, 9));
show("with-nan", () => [1, 2, 3].with(NaN, 9));
show("with-str-idx", () => [1, 2, 3].with("1", 9));
show("with-noargs", () => [1, 2, 3].with());
show("with-no-value", () => [1, 2, 3].with(0));
show("with-oob", () => [1, 2, 3].with(3, 9));
show("with-oob-frac", () => [1, 2, 3].with(3.9, 9));
show("with-neg-oob", () => [1, 2, 3].with(-4, 9));
show("with-inf", () => [1, 2].with(Infinity, 9));
show("with-neg-inf", () => [1, 2].with(-Infinity, 9));
show("with-huge", () => [1, 2].with(1e21, 9));
show("with-empty", () => [].with(0, 9));
show("with-empty-noargs", () => [].with());
show("with-bigint-idx", () => [1, 2].with(0n, 9));
show("with-symbol-idx", () => [1, 2].with(Symbol(), 9));
// with: holes -> dense undefined, frozen ok, receiver untouched
show("with-holes", () => {
  let r = [1, , 3].with(0, 9);
  return [r, 1 in r, r.length];
});
show("with-frozen", () => Object.freeze([1, 2]).with(0, 9));
let orig = [1, 2, 3];
orig.with(0, 9);
orig.toSpliced(0, 1, "x");
console.log("orig-untouched", JSON.stringify(orig));
// with: generic this
show("with-like", () =>
  Array.prototype.with.call({ length: 3, 0: "a", 2: "c" }, 1, "b"));
show("with-string-this", () =>
  Array.prototype.with.call("abc", 1, "X"));
show("with-null-this", () => Array.prototype.with.call(null, 0, 1));
show("with-undef-this", () =>
  Array.prototype.with.call(undefined, 0, 1));
show("with-num-this", () => Array.prototype.with.call(5, 0, 1));
show("with-like-len-frac", () =>
  Array.prototype.with.call(
    { length: 2.9, 0: "a", 1: "b", 2: "c" }, 2, "z"));
// with: length read before index conversion; replaced index
// is not [[Get]] (its getter must not fire)
show("with-order", () => {
  let o = [];
  let like = { get length() { o.push("len"); return 2; },
               get 0() { o.push("g0"); return "a"; },
               get 1() { o.push("g1"); return "b"; } };
  let r = Array.prototype.with.call(
    like, { valueOf() { o.push("idx"); return 1; } }, "z");
  return [r, o];
});
// toSpliced: basics + clamping
show("ts-basic", () => [1, 2, 3, 4].toSpliced(1, 2, "a", "b", "c"));
show("ts-noargs", () => [1, 2, 3].toSpliced());
show("ts-start-only", () => [1, 2, 3].toSpliced(1));
show("ts-start-undef", () => [1, 2, 3].toSpliced(undefined));
show("ts-neg", () => [1, 2, 3].toSpliced(-1, 1, "x"));
show("ts-neg-big", () => [1, 2, 3].toSpliced(-99, 2));
show("ts-start-big", () => [1, 2, 3].toSpliced(99, 1, "x"));
show("ts-del-neg", () => [1, 2, 3].toSpliced(1, -5, "x"));
show("ts-del-big", () => [1, 2, 3].toSpliced(1, 99, "x"));
show("ts-del-undef", () => [1, 2, 3].toSpliced(1, undefined, "x"));
show("ts-frac", () => [1, 2, 3, 4].toSpliced(1.9, 1.9, "x"));
show("ts-nan", () => [1, 2, 3].toSpliced(NaN, NaN, "x"));
show("ts-inf-start", () => [1, 2].toSpliced(Infinity, 1, "x"));
show("ts-neg-inf-start", () => [1, 2].toSpliced(-Infinity, 1, "x"));
show("ts-inf-del", () => [1, 2, 3].toSpliced(0, Infinity));
show("ts-huge", () => [1, 2, 3].toSpliced(-1e21, 1e21, "x"));
show("ts-insert-only", () => [1, 2].toSpliced(1, 0, "a", "b"));
show("ts-empty", () => [].toSpliced(0, 0, "x"));
show("ts-bigint-start", () => [1, 2].toSpliced(0n, 1));
// toSpliced: holes -> dense, generic this
show("ts-holes", () => {
  let r = [1, , 3, , 5].toSpliced(1, 1, "x");
  return [r, Object.keys(r), 3 in r];
});
show("ts-like", () =>
  Array.prototype.toSpliced.call(
    { length: 3, 0: "a", 2: "c" }, 1, 1, "b"));
show("ts-string-this", () =>
  Array.prototype.toSpliced.call("abc", 1, 1, "X"));
show("ts-null-this", () =>
  Array.prototype.toSpliced.call(null, 0, 0));
show("ts-num-this", () =>
  Array.prototype.toSpliced.call(5, 0, 0, "x"));
// toSpliced: length, then start, then deleteCount conversions
show("ts-order", () => {
  let o = [];
  let like = { get length() { o.push("len"); return 3; },
               0: "a", 1: "b", 2: "c" };
  let r = Array.prototype.toSpliced.call(
    like,
    { valueOf() { o.push("start"); return 1; } },
    { valueOf() { o.push("del"); return 1; } },
    "x");
  return [r, o];
});
// species ignored: constructor is never consulted (a
// throwing constructor getter must not fire) and the result
// is a plain Array
let speciesTrap = [1, 2, 3];
Object.defineProperty(speciesTrap, "constructor", {
  get() { throw new Error("constructor consulted"); }
});
show("species-with", () => {
  let r = speciesTrap.with(0, 9);
  return [r, Array.isArray(r),
          Object.getPrototypeOf(r) === Array.prototype];
});
show("species-ts", () => {
  let r = speciesTrap.toSpliced(0, 1);
  return [r, Array.isArray(r),
          Object.getPrototypeOf(r) === Array.prototype];
});
// Proxy receiver: length + copied elements go through [[Get]]
show("proxy-with", () => {
  let traps = [];
  let p = new Proxy([1, 2, 3], {
    get(t, k) { traps.push(String(k)); return Reflect.get(t, k); }
  });
  let r = p.with(1, 9);
  return [r, traps];
});
show("proxy-ts", () => {
  let traps = [];
  let p = new Proxy([1, 2, 3], {
    get(t, k) { traps.push(String(k)); return Reflect.get(t, k); }
  });
  let r = p.toSpliced(1, 1, "x");
  return [r, traps];
});
// shape: name/length/descriptor on Array.prototype
for (let name of ["with", "toSpliced"]) {
  let d = Object.getOwnPropertyDescriptor(Array.prototype, name);
  console.log("shape", name, typeof d.value, d.value.name,
              d.value.length, d.writable, d.enumerable,
              d.configurable);
}
