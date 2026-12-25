// Round 115: ArrayBuffer detached wording + resizable
// views (WPT/Test262 + Node audit): V8 detached messages
// for ArrayBuffer/TypedArray/DataView methods, length-
// tracking and out-of-bounds resizable views, transfer
// preserving resizability, structuredClone and Web API /
// Buffer differences. Exact error name+message printed.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
function det() {
  const b = new ArrayBuffer(8);
  const v = new Uint8Array(b, 2, 4);
  v.set([1, 2, 3, 4]);
  const dv = new DataView(b, 2, 4);
  b.transfer();
  return [b, v, dv];
}
// ArrayBuffer methods + getters
t("ab slice", () => det()[0].slice());
t("ab slice getter", () => { let c = 0; try {
  det()[0].slice({ valueOf() { c++; return 0; } });
} catch (e) { return [c, e.message]; } });
t("ab transfer", () => det()[0].transfer());
t("ab transfer neg", () => det()[0].transfer(-1));
t("ab transferToFixedLength", () => det()[0].transferToFixedLength());
console.log("ttfl name/len",
  ArrayBuffer.prototype.transferToFixedLength.name,
  ArrayBuffer.prototype.transferToFixedLength.length,
  ArrayBuffer.prototype.transfer.length);
t("ab resize fixed", () => new ArrayBuffer(4).resize(2));
t("ab resize detached fixed", () => det()[0].resize(2));
t("ab resize detached resizable", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  b.transfer(); return b.resize(-1);
});
t("ab getters detached", () => { const b = det()[0];
  return [b.byteLength, b.maxByteLength, b.resizable, b.detached]; });
t("ab getters detached resizable", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  b.transfer();
  return [b.byteLength, b.maxByteLength, b.resizable, b.detached];
});
t("transfer preserves resizable", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  new Uint8Array(b).set([9]);
  const o = b.transfer(12);
  return [o.byteLength, o.maxByteLength, o.resizable,
          new Uint8Array(o)[0], new Uint8Array(o)[11]];
});
t("transferToFixedLength fixed", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const o = b.transferToFixedLength();
  return [o.byteLength, o.maxByteLength, o.resizable];
});
t("slice getter detaches", () => {
  const b = new ArrayBuffer(8);
  try { return b.slice({ valueOf() { b.transfer(); return 0; } }); }
  catch (e) { return e.message; }
});
// TypedArray getters / index access
t("ta getters detached", () => { const v = det()[1];
  return [v.length, v.byteLength, v.byteOffset, v[0],
          0 in v, Object.keys(v), 
          Object.getOwnPropertyDescriptor(v, "0") === undefined,
          delete v[0]]; });
t("ta defineProperty detached", () => {
  Object.defineProperty(det()[1], "0", { value: 1 });
});
t("ta defineProperty non-index detached", () => {
  const v = det()[1];
  Object.defineProperty(v, "x", { value: 7 });
  return v.x;
});
for (const [label, f] of [
  ["set", (v) => v.set([1])],
  ["set empty", (v) => v.set([])],
  ["slice", (v) => v.slice()],
  ["fill", (v) => v.fill(1)],
  ["copyWithin", (v) => v.copyWithin(0)],
  ["reverse", (v) => v.reverse()],
  ["toReversed", (v) => v.toReversed()],
  ["sort", (v) => v.sort()],
  ["sort bad cmp", (v) => v.sort(1)],
  ["toSorted", (v) => v.toSorted()],
  ["toSorted bad cmp", (v) => v.toSorted(1)],
  ["map", (v) => v.map((x) => x)],
  ["map null", (v) => v.map(null)],
  ["forEach", (v) => v.forEach(() => {})],
  ["filter", (v) => v.filter(() => true)],
  ["every", (v) => v.every(() => true)],
  ["some", (v) => v.some(() => true)],
  ["find", (v) => v.find(() => true)],
  ["findIndex", (v) => v.findIndex(() => true)],
  ["findLast", (v) => v.findLast(() => true)],
  ["findLastIndex", (v) => v.findLastIndex(() => true)],
  ["reduce", (v) => v.reduce((a, x) => a + x, 0)],
  ["reduceRight", (v) => v.reduceRight((a, x) => a + x, 0)],
  ["at", (v) => v.at(0)],
  ["indexOf", (v) => v.indexOf(1)],
  ["lastIndexOf", (v) => v.lastIndexOf(1)],
  ["includes", (v) => v.includes(1)],
  ["join", (v) => v.join()],
  ["toString", (v) => v.toString()],
  ["toLocaleString", (v) => v.toLocaleString()],
  ["with", (v) => v.with(0, 9)],
  ["keys", (v) => v.keys()],
  ["values", (v) => v.values()],
  ["entries", (v) => v.entries()],
  ["iterator", (v) => v[Symbol.iterator]()],
  ["subarray", (v) => v.subarray(0)],
]) t("ta " + label + " detached", () => f(det()[1]));
t("ta set source detached", () => new Uint8Array(4).set(det()[1]));
t("ta set detached neg offset", () => det()[1].set([], -1));
t("ta iterator next after detach", () => {
  const b = new ArrayBuffer(4); const v = new Uint8Array(b);
  const it = v.values(); it.next(); b.transfer();
  return it.next();
});
t("ta iterator done then detach", () => {
  const b = new ArrayBuffer(1); const v = new Uint8Array(b);
  const it = v.keys(); it.next(); it.next(); b.transfer();
  return it.next();
});
t("ta map cb detaches", () => {
  const b = new ArrayBuffer(4); const v = new Uint8Array(b);
  v.set([1, 2, 3, 4]); let c = 0;
  return [...v.map((x) => { c++; if (c === 1) b.transfer(); return x; })];
});
// constructors
t("ctor detached buffer", () => new Uint8Array(det()[0]));
t("ctor detached buffer len0", () => new Uint8Array(det()[0], 0, 0));
t("ctor detached ta", () => new Uint8Array(det()[1]));
t("ctor detached dv", () => new Uint8Array(det()[2]).length);
t("ta from detached", () => Uint8Array.from(det()[1]));
t("ta from detached map", () => Uint8Array.from(det()[1], (x) => x));
t("ta from detached bad map", () => Uint8Array.from(det()[1], null));
t("ctor neg offset", () => new Uint8Array(new ArrayBuffer(4), -1));
t("ctor neg length", () => new Uint8Array(new ArrayBuffer(4), 0, -1));
t("ctor off beyond", () => new Uint8Array(new ArrayBuffer(4), 8));
t("ctor len beyond", () => new Uint8Array(new ArrayBuffer(4), 0, 8));
t("ctor misaligned detached", () => new Uint16Array(det()[0], 1));
// DataView
t("dv ctor detached", () => new DataView(det()[0]));
t("dv ctor detached off", () => new DataView(det()[0], 2));
t("dv ctor neg offset", () => new DataView(new ArrayBuffer(4), -1));
t("dv ctor neg length detached", () => new DataView(det()[0], 0, -1));
t("dv get detached", () => det()[2].getUint8(0));
t("dv set detached", () => det()[2].setUint8(0, 1));
t("dv getFloat64 detached", () => det()[2].getFloat64(0));
t("dv byteLength detached", () => det()[2].byteLength);
t("dv byteOffset detached", () => det()[2].byteOffset);
t("dv buffer detached", () => det()[2].buffer.detached);
t("dv offset getter detached", () => { let c = 0; try {
  det()[2].getUint8({ valueOf() { c++; return 0; } });
} catch (e) { return [c, e.message]; } });
t("dv set value getter detaches", () => {
  const b = new ArrayBuffer(4); const dv = new DataView(b);
  try { dv.setUint8(0, { valueOf() { b.transfer(); return 1; } }); }
  catch (e) { return e.message; }
});
// resizable: fixed OOB + length-tracking
t("oob fixed view", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 4, 4);
  b.resize(4);
  return [v.length, v.byteLength, v.byteOffset, v[0]];
});
for (const [label, f] of [
  ["fill", (v) => v.fill(1)], ["set", (v) => v.set([1])],
  ["slice", (v) => v.slice()], ["map", (v) => v.map((x) => x)],
  ["join", (v) => v.join()],
]) t("oob " + label, () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 4, 4);
  b.resize(4);
  return f(v);
});
t("oob subarray at end", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 4, 4);
  b.resize(4);
  return v.subarray(0).length;
});
t("oob subarray beyond", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 4, 4);
  b.resize(2);
  return v.subarray(0).length;
});
t("tracking shrink/grow", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 2);
  const a = [v.length, v.byteLength, v.byteOffset];
  b.resize(4);
  a.push(v.length, v.byteLength, v.byteOffset);
  v.fill(7);
  b.resize(16);
  a.push(v.length, [...v].join(","));
  return a;
});
t("tracking subarray grow", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 2);
  const sub = v.subarray(1);
  b.resize(16);
  return [sub.length, v.length];
});
t("tracking dv shrink", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const dv = new DataView(b, 2);
  b.resize(4);
  return [dv.byteLength, dv.byteOffset, dv.getUint8(0)];
});
t("oob dv", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const dv = new DataView(b, 4, 4);
  b.resize(4);
  return dv.byteLength;
});
t("oob dv get", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const dv = new DataView(b, 4, 4);
  b.resize(4);
  return dv.getUint8(0);
});
// structuredClone
t("clone detached buffer", () => structuredClone(det()[0]));
t("clone detached view", () => structuredClone(det()[1]));
t("clone detached dv", () => structuredClone(det()[2]));
t("clone transfer detached other", () =>
  structuredClone(1, { transfer: [det()[0]] }));
t("clone resizable", () => {
  const o = structuredClone(new ArrayBuffer(8, { maxByteLength: 16 }));
  return [o.byteLength, o.maxByteLength, o.resizable];
});
t("clone tracking", () => {
  const b = new ArrayBuffer(8, { maxByteLength: 16 });
  const v = new Uint8Array(b, 2);
  b.resize(4);
  const o = structuredClone(v);
  return [o.length, o.buffer.byteLength, o.buffer.maxByteLength];
});
// Web APIs + Buffer audit
t("textdecoder detached", () => new TextDecoder().decode(det()[0]));
t("textdecoder detached view", () => new TextDecoder().decode(det()[1]));
t("blob detached buffer", () => new Blob([det()[0]]).size);
t("blob detached view", () => new Blob([det()[1]]).size);
t("blob detached dv", () => new Blob([det()[2]]).size);
t("file detached buffer", () => new File([det()[0]], "x").size);
t("response detached", async () => 0);
console.log("response detached status", new Response(det()[0]).status);
t("getRandomValues detached", () =>
  crypto.getRandomValues(det()[1]).length);
t("getRandomValues dv", () =>
  crypto.getRandomValues(new DataView(new ArrayBuffer(4))));
t("encodeInto detached", () =>
  new TextEncoder().encodeInto("hi", det()[1]));
t("buffer from detached buffer", () => Buffer.from(det()[0]).length);
t("buffer from detached view", () => Buffer.from(det()[1]).length);
t("buffer from detached dv", () => Buffer.from(det()[2]).length);
t("buffer byteLength detached", () => Buffer.byteLength(det()[0]));
console.log("done");
