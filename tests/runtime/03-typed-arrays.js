// Typed arrays / ArrayBuffer / DataView
const u8 = new Uint8Array([1, 2, 255, 256, -1]);
console.log(u8.join(","), u8.length, u8.byteLength, u8.BYTES_PER_ELEMENT);
console.log(u8 instanceof Uint8Array, Object.prototype.toString.call(u8));
u8[0] = 9;
console.log(u8[0], Array.from(u8).join("-"), [...u8].length);
const i16 = new Int16Array([32767, 32768, -32769]);
console.log(i16.join(","));
const clamped = new Uint8ClampedArray([-5, 300, 12.6, NaN]);
console.log(clamped.join(","));
const f64 = new Float64Array([1.5, Math.PI]);
console.log(f64[0], f64[1] === Math.PI, f64.BYTES_PER_ELEMENT);
const f32 = new Float32Array([0.1]);
console.log(f32[0] !== 0.1, Math.abs(f32[0] - 0.1) < 1e-8);
const buf = new ArrayBuffer(8);
const view = new Uint32Array(buf);
view[0] = 0xdeadbeef;
console.log(new Uint8Array(buf).join(","), buf.byteLength);
const sub = new Uint8Array([10, 20, 30, 40]).subarray(1, 3);
sub[0] = 99;
console.log(sub.join(","), sub.byteOffset);
const target = new Uint8Array(4);
target.set([7, 8], 1);
target.set(new Uint8Array([9]), 3);
console.log(target.join(","));
console.log(new Uint8Array([3, 1, 2]).sort().join(","));
console.log(new Uint8Array([1, 2, 3]).map((x) => x * 10).join(","),
  new Uint8Array([1, 2, 3, 4]).filter((x) => x % 2 === 0).join(","));
console.log(Uint8Array.from([5, 6], (x) => x + 1).join(","),
  Uint8Array.of(7, 8).join(","));
console.log(new Uint8Array([1, 2, 3]).slice(1).join(","),
  new Uint8Array([1, 2, 3]).indexOf(2),
  new Uint8Array([1, 2, 3]).includes(3),
  new Uint8Array([1, 2, 3]).at(-1));
const dv = new DataView(new ArrayBuffer(16));
dv.setInt16(0, -1234);
dv.setUint32(2, 0xcafebabe, true);
dv.setFloat64(6, Math.E);
console.log(dv.getInt16(0), dv.getUint32(2, true).toString(16),
  dv.getFloat64(6) === Math.E, dv.byteLength);
dv.setBigInt64(0, -42n);
console.log(dv.getBigInt64(0), dv.getBigUint64(0) > 0n);
const big = new BigInt64Array([10n, -20n]);
console.log(big.join(","), big[0] + big[1]);
console.log(ArrayBuffer.isView(u8), ArrayBuffer.isView(dv),
  ArrayBuffer.isView({}));
const sliced = new Uint8Array([1, 2, 3, 4]).buffer.slice(1, 3);
console.log(new Uint8Array(sliced).join(","));
const transferable = new ArrayBuffer(4);
new Uint8Array(transferable).set([1, 2, 3, 4]);
const moved = transferable.transfer();
console.log(transferable.detached, transferable.byteLength,
  new Uint8Array(moved).join(","));
try { new Uint8Array(new ArrayBuffer(3), 1, 2); console.log("no-throw"); }
catch (e) { console.log("range", e.name); }
