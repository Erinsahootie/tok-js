// structuredClone
const original = {
  nested: { list: [1, "two", null, true] },
  when: new Date(1234567890),
  map: new Map([["k", { v: 1 }]]),
  set: new Set([1, 2]),
  bytes: new Uint8Array([9, 8, 7]),
  re: /ab+c/gi,
  nan: NaN,
  negZero: -0,
  big: 42n
};
original.self = original;
const copy = structuredClone(original);
console.log(copy.nested.list.join(","), copy !== original,
  copy.nested !== original.nested);
console.log(copy.when instanceof Date, copy.when.getTime());
const setValues = [];
copy.set.forEach((v) => setValues.push(v));
console.log(copy.map.get("k").v, setValues.join("-"));
console.log(copy.bytes.join(","), copy.bytes instanceof Uint8Array,
  copy.bytes !== original.bytes);
console.log(copy.re.source, copy.re.flags);
console.log(Number.isNaN(copy.nan), 1 / copy.negZero, copy.big);
console.log(copy.self === copy);
copy.nested.list[0] = 99;
console.log(original.nested.list[0]);
try { structuredClone(() => {}); console.log("no-throw"); }
catch (e) { console.log("clone-fn", e.name); }
try { structuredClone(Symbol("s")); console.log("no-throw"); }
catch (e) { console.log("clone-sym", e.name); }
const buffer = new ArrayBuffer(4);
new Uint8Array(buffer).set([1, 2, 3, 4]);
const moved = structuredClone(buffer, { transfer: [buffer] });
console.log(buffer.detached, new Uint8Array(moved).join(","));
console.log(structuredClone(undefined), structuredClone(null),
  structuredClone("text"));
