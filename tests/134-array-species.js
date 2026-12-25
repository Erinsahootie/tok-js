// Round 134 (Test262 built-ins/Array/prototype/* species):
// ArraySpeciesCreate -- subclass results for slice/concat/
// filter/map/splice/flat/flatMap, Symbol.species override,
// and Array.of/from honouring a constructor `this`.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
class Sub extends Array {}
t("slice species", () => {
  const r = new Sub(1, 2, 3).slice(1);
  return [r.constructor.name, r instanceof Sub, [...r]];
});
t("concat species", () => {
  const r = new Sub(1).concat([2], 3);
  return [r.constructor.name, [...r]];
});
t("filter species", () => {
  const r = new Sub(1, 2, 3).filter(x => x > 1);
  return [r.constructor.name, [...r]];
});
t("map species", () => {
  const r = new Sub(1, 2).map(x => x * 2);
  return [r.constructor.name, [...r]];
});
t("splice species", () => {
  const a = new Sub(1, 2, 3);
  const r = a.splice(1, 1);
  return [r.constructor.name, [...r], [...a]];
});
t("flat species", () => {
  const r = new Sub([1], [2]).flat();
  return [r.constructor.name, [...r]];
});
t("flatMap species", () => {
  const r = new Sub(1, 2).flatMap(x => [x, x]);
  return [r.constructor.name, [...r]];
});
t("species override Array", () => {
  class S extends Array {
    static get [Symbol.species]() { return Array; }
  }
  const r = new S(1, 2).slice();
  return [r.constructor.name, r instanceof S, [...r]];
});
t("species override custom ctor", () => {
  class Custom extends Array {}
  class S extends Array {
    static get [Symbol.species]() { return Custom; }
  }
  const r = new S(1, 2).map(x => x);
  return [r.constructor.name, [...r]];
});
t("species null", () => {
  class S extends Array {
    static get [Symbol.species]() { return null; }
  }
  const r = new S(1, 2).slice();
  return [r.constructor.name, [...r]];
});
t("species undefined", () => {
  class S extends Array {
    static get [Symbol.species]() { return undefined; }
  }
  const r = new S(1, 2).filter(() => true);
  return [r.constructor.name, [...r]];
});
t("species non-constructor", () => {
  class S extends Array {
    static get [Symbol.species]() { return 42; }
  }
  return new S(1, 2).slice();
});
t("species getter throws", () => {
  class S extends Array {
    static get [Symbol.species]() { throw new Error("boom"); }
  }
  return new S(1, 2).slice();
});
t("constructor plain object", () => {
  const a = [1, 2, 3];
  a.constructor = { [Symbol.species]: Array };
  const r = a.slice(1);
  return [r.constructor.name, [...r]];
});
t("constructor undefined", () => {
  const a = [1, 2];
  a.constructor = undefined;
  const r = a.map(x => x);
  return [r.constructor.name, [...r]];
});
t("species length argument", () => {
  const seen = [];
  class S extends Array {
    constructor(...args) { super(...args); seen.push(args); }
  }
  const r = new S(1, 2, 3).slice(1);
  return [seen, [...r]];
});
t("Array.of subclass", () => {
  const r = Sub.of(1, 2, 3);
  return [r.constructor.name, r instanceof Sub, [...r]];
});
t("Array.from subclass", () => {
  const r = Sub.from([1, 2], x => x * 2);
  return [r.constructor.name, [...r]];
});
t("Array.of custom this", () => {
  function C(...args) { this.args = args; }
  const r = Array.of.call(C, 1, 2);
  return [r instanceof C, r.args];
});
t("Array.from custom this", () => {
  function C(len) { this.len = len; }
  const r = Array.from.call(C, [10, 20]);
  return [r instanceof C, r.len, r[0], r[1], r.length];
});
t("Array.of non-constructor this", () =>
  Array.of.call(() => {}, 1, 2));
t("Array.from non-constructor this", () =>
  Array.from.call(() => {}, [1, 2]));
t("toSorted species is Array", () => {
  const r = new Sub(3, 1).toSorted();
  return [r.constructor.name, [...r]];
});
t("toReversed species is Array", () => {
  const r = new Sub(1, 2).toReversed();
  return [r.constructor.name, [...r]];
});
t("with species is Array", () => {
  const r = new Sub(1, 2).with(0, 9);
  return [r.constructor.name, [...r]];
});
t("toSpliced species is Array", () => {
  const r = new Sub(1, 2).toSpliced(0, 1);
  return [r.constructor.name, [...r]];
});
t("subclass length semantics", () => {
  const a = new Sub(3);
  return [a.length, a instanceof Array, Array.isArray(a)];
});
t("subclass push/pop", () => {
  const a = new Sub(1, 2);
  a.push(3);
  return [a.pop(), a.length, [...a]];
});
t("species descriptor", () => {
  const d = Object.getOwnPropertyDescriptor(Array, Symbol.species);
  return [typeof d.get, d.set, d.enumerable, d.configurable,
          Array[Symbol.species] === Array,
          Sub[Symbol.species] === Sub];
});
