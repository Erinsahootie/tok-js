// SharedArrayBuffer + Atomics (single-realm)
let b = new SharedArrayBuffer(16); let a = new Int32Array(b);
console.log(b.byteLength, a.length, b instanceof ArrayBuffer);
console.log(Atomics.add(a, 0, 5), a[0], Atomics.load(a, 0), Atomics.store(a, 0, 9));
console.log(Atomics.compareExchange(a, 0, 9, 10), a[0], Atomics.exchange(a, 0, 3), a[0]);
console.log(Atomics.sub(a, 0, 1), Atomics.and(a, 0, 1), Atomics.or(a, 0, 4), Atomics.xor(a, 0, 1), a[0]);
console.log(Atomics.isLockFree(4), Atomics.isLockFree(3), Atomics.isLockFree(8));
console.log(Atomics.notify(a, 0), Atomics.wait(a, 0, 999, 0), Atomics.wait(a, 0, a[0], 0));
console.log(Atomics.waitAsync(a, 0, 999, 0));
console.log(b.growable, b.maxByteLength, typeof b.grow, typeof b.slice);
try { Atomics.add(new Float64Array(1), 0, 1); } catch (e) { console.log(e.name, e.message); }
try { Atomics.load(a, 99); } catch (e) { console.log(e.name, e.message); }
let big = new BigInt64Array(new SharedArrayBuffer(8));
console.log(Atomics.add(big, 0, 5n), big[0]);
console.log(Object.prototype.toString.call(b), Object.prototype.toString.call(Atomics));
console.log(Atomics.pause());
