// Shortest round-trip number printing: printf %.*e alone
// misses spec digits when its candidate parses to the
// neighbouring double (2^-24 -> 5.960464477539063e-8, not
// the exact 5.9604644775390625e-8).
console.log(String(2 ** -24), String(2 ** -25), String(5e-324));
console.log(String(0.1 + 0.2), String(1 / 3), String(2 / 3));
console.log(new Float16Array([2 ** -24])[0],
  new Float16Array([0.1])[0], Math.f16round(2 ** -24));
console.log((2 ** -24).toExponential(), (0.1 + 0.2).toExponential());
console.log(JSON.stringify([2 ** -24, 0.1 + 0.2, 1e21, 1e-7]));
const dv = new DataView(new ArrayBuffer(8));
let seed = 987654321;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; }
let bad = 0, n = 0;
for (let i = 0; i < 800; i++) {
  dv.setUint32(0, (rnd() << 1) ^ (rnd() & 1));
  dv.setUint32(4, (rnd() << 1) ^ (rnd() & 1));
  const x = dv.getFloat64(0);
  if (!isFinite(x) || x === 0) continue;
  n++;
  if (Number(String(x)) !== x) bad++;
  if (i % 80 === 0) console.log(String(x));
}
console.log("roundtrip", n, "bad", bad);
for (let e = -300; e < 300; e += 37)
  console.log(String(2 ** e), String(3 * 2 ** e));
