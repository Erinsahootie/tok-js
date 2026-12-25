// Test262 TypedArray BYTES_PER_ELEMENT / prototype / from / of
for (const n of ["Int8Array","Uint8Array","Uint8ClampedArray","Int16Array","Uint16Array","Int32Array","Uint32Array","Float32Array","Float64Array","BigInt64Array","BigUint64Array"]) {
  const C = globalThis[n];
  console.log(n, C.BYTES_PER_ELEMENT, Object.keys(C), Object.keys(C.prototype));
  console.log(JSON.stringify(Object.getOwnPropertyDescriptor(C, "BYTES_PER_ELEMENT")));
  console.log(JSON.stringify(Object.getOwnPropertyDescriptor(C.prototype, "BYTES_PER_ELEMENT")));
  const pd = Object.getOwnPropertyDescriptor(C, "prototype");
  console.log(pd.writable, pd.enumerable, pd.configurable, pd.value === C.prototype);
  console.log(Object.getOwnPropertyNames(C).filter(x=>x!=="fromBase64"&&x!=="fromHex"), Object.getOwnPropertyNames(C.prototype).filter(x=>x!=="toBase64"&&x!=="toHex"&&x!=="setFromBase64"&&x!=="setFromHex"));
}
console.log(Uint8Array.from === Int8Array.from, Uint8Array.of === Int8Array.of);
console.log(Uint8Array.from.length, Uint8Array.of.length, Uint8Array.from.name, Uint8Array.of.name);
console.log(Object.getOwnPropertyDescriptor(Uint8Array, "from"), Object.getOwnPropertyDescriptor(Uint8Array, "of"));
console.log(Array.from(Uint8Array.from([1,2,3], x => x * 2)), Array.from(Uint16Array.of(4,5)));
console.log(Object.keys(Uint8Array));
const B = Object.getPrototypeOf(Uint8Array);
console.log(B.name, B.length, Object.keys(B));
