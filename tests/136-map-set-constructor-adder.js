// Round 136 (Test262 built-ins/Map, Set): the constructor
// adder -- Map/Set construction calls this.set/this.add
// (subclass overrides observe/transform entries), and
// groupBy / species-adjacent statics on subclasses.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("map subclass set override", () => {
  class M extends Map {
    set(k, v) { return super.set(k, v * 2); }
  }
  const m = new M([[1, 2], [3, 4]]);
  return [m.get(1), m.get(3), m instanceof Map];
});
t("set subclass add override", () => {
  class S extends Set {
    add(v) { return super.add(v * 2); }
  }
  return [...new S([1, 2, 3])];
});
t("map adder call count", () => {
  let calls = 0;
  class M extends Map {
    set(k, v) { calls++; return super.set(k, v); }
  }
  const m = new M([[1, 1], [2, 2]]);
  m.set(3, 3);
  return [calls, m.size];
});
t("set adder call count", () => {
  let calls = 0;
  class S extends Set {
    add(v) { calls++; return super.add(v); }
  }
  const s = new S([1, 2]);
  s.add(3);
  return [calls, s.size];
});
t("map adder this", () => {
  let seenThis = null;
  class M extends Map {
    set(k, v) { seenThis = this; return super.set(k, v); }
  }
  const m = new M([[1, 1]]);
  return seenThis === m;
});
t("map constructor from map subclass", () => {
  class M extends Map {}
  const m = new M(new Map([[1, 2]]));
  return [m.get(1), m instanceof M];
});
t("set constructor from set subclass", () => {
  class S extends Set {}
  const s = new S(new Set([1, 2]));
  return [[...s], s instanceof S];
});
t("map groupBy subclass", () => {
  class M extends Map {}
  const m = M.groupBy([1, 2, 3], x => x % 2);
  return [m instanceof M, m.get(1), m.get(0)];
});
t("map species descriptor", () => {
  const d = Object.getOwnPropertyDescriptor(Map, Symbol.species);
  return d ? [typeof d.get, d.configurable] : "none";
});
t("set species descriptor", () => {
  const d = Object.getOwnPropertyDescriptor(Set, Symbol.species);
  return d ? [typeof d.get, d.configurable] : "none";
});
t("weakmap subclass set override", () => {
  class W extends WeakMap {
    set(k, v) { return super.set(k, v * 2); }
  }
  const key = {};
  const w = new W([[key, 21]]);
  return w.get(key);
});
t("weakset subclass add override", () => {
  let calls = 0;
  class W extends WeakSet {
    add(v) { calls++; return super.add(v); }
  }
  const key = {};
  const w = new W([key]);
  return [calls, w.has(key)];
});
t("map constructor iterator closing on throw", () => {
  let closed = 0;
  const iterable = {
    [Symbol.iterator]() {
      let i = 0;
      return {
        next() {
          i++;
          if (i === 1) return { value: [1, 1], done: false };
          throw new Error("boom");
        },
        return() { closed++; return { done: true }; }
      };
    }
  };
  try { new Map(iterable); return ["no-throw", closed]; }
  catch (e) { return ["ERR", e.message, closed]; }
});
t("set constructor iterator closing on bad adder", () => {
  class S extends Set {
    add(v) { throw new Error("nope"); }
  }
  let closed = 0;
  const iterable = {
    [Symbol.iterator]() {
      return {
        next: () => ({ value: 1, done: false }),
        return() { closed++; return { done: true }; }
      };
    }
  };
  try { new S(iterable); return ["no-throw", closed]; }
  catch (e) { return ["ERR", e.message, closed]; }
});
t("array from subclass iterator", () => {
  class S extends Set {}
  return Array.from(new S([1, 2]));
});
