// Test262 Function.prototype length/name/arguments/caller,
// Array.fromAsync errors
console.log(Function.prototype.length, JSON.stringify(Function.prototype.name));
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(Function.prototype, "length")));
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(Function.prototype, "name")));
console.log(Object.keys(Function.prototype));
for (const k of ["arguments", "caller"]) {
  try { console.log(Function.prototype[k]); } catch (e) { console.log(k, e.name, e.message); }
  const d = Object.getOwnPropertyDescriptor(Function.prototype, k);
  console.log(k, d.enumerable, d.configurable, typeof d.get, typeof d.set);
}
function foo(a, b) {}
console.log(foo.length, foo.name);
const o = { bar(x) {} };
console.log(o.bar.length, o.bar.name);
async function main() {
  console.log(await Array.fromAsync([1,2,3], async x => x * 2));
  async function* g() { yield 1; yield 2; }
  console.log(await Array.fromAsync(g()));
  for (const a of [[], [null], [[1], 5]]) {
    try { await Array.fromAsync(...a); } catch (e) { console.log(e.name, e.message); }
  }
}
main();
