// Float16Array + DataView getFloat16/setFloat16
const a = new Float16Array([1.5, 65520, 1.005, -0, NaN, Infinity, 0.1, 65504]);
console.log(a.join(), a.length, Float16Array.BYTES_PER_ELEMENT,
  a.BYTES_PER_ELEMENT, Object.keys(Float16Array), 1 / a[3]);
console.log(Float16Array.from([0.1, 2.5]).join());
console.log(new Float16Array(new Uint16Array([0x3c00, 0x7e00, 0x8000]).buffer).join());
const b = new Float16Array(2); b[0] = 1.005; b[1] = "3.5";
console.log(b.join(), b instanceof Float16Array, ArrayBuffer.isView(b),
  Object.prototype.toString.call(b));
const dv = new DataView(new ArrayBuffer(4));
dv.setFloat16(0, 1.5); dv.setFloat16(2, -2.5, true);
console.log(dv.getFloat16(0), dv.getFloat16(2, true),
  dv.getUint16(0).toString(16), dv.getUint16(2, true).toString(16));
dv.setUint16(0, 0x3555);
console.log(dv.getFloat16(0));
console.log(dv.getFloat16.length, dv.setFloat16.length);
try { dv.getFloat16(3); } catch (e) { console.log(e.name, e.message); }
