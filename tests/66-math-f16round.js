// Test262 built-ins/Math/f16round
console.log(typeof Math.f16round, Math.f16round.length, Math.f16round.name);
for (const v of [0,-0,1,-1,1.337,1.5,65504,65519,65520,65536,1e10,Infinity,-Infinity,NaN,
  2.9802322387695312e-8,8.940696716308594e-8,0.00006097555160522461,
  "1.5",null,true,undefined]) console.log(String(v), Math.f16round(v));
console.log(Math.f16round(Math.pow(2,-24))===Math.pow(2,-24));
console.log(1/Math.f16round(-0), 1/Math.f16round(-1e-9));
// ties to even at f16 quantum
console.log(Math.f16round(1 + Math.pow(2,-11)), Math.f16round(1 + 3*Math.pow(2,-11)));
try { Math.f16round(1n); } catch (e) { console.log(e.name, e.message); }
let seed = 12345, bad = 0;
for (let i = 0; i < 2000; i++) {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  const x = (seed / 2147483648 - 0.5) * Math.pow(2, (seed % 40) - 20);
  const y = Math.f16round(x);
  if (Math.f16round(y) !== y) bad++;
}
console.log("idempotent bad", bad);
