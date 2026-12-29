// Iterator helpers (ES2025): Iterator global + prototype helpers
console.log(typeof Iterator);
try { Iterator(); } catch (e) { console.log(e.name, e.message); }
try { new Iterator(); } catch (e) { console.log(e.name, e.message); }
console.log(Iterator.from([1, 2]).next().value);
console.log(Iterator.from({ next: () => ({ value: 9, done: false }) }).next().value);
try { Iterator.from(5); } catch (e) { console.log(e.name, e.message); }
console.log([1, 2, 3].values().take(2).toArray());
console.log([1, 2, 3].values().drop(1).toArray());
console.log([1, 2, 3].values().filter(x => x > 1).map(x => x * 10).toArray());
console.log([1, 2].values().flatMap(x => [x, x]).toArray());
console.log([1, 2, 3].values().reduce((a, b) => a + b));
console.log([1, 2, 3].values().reduce((a, b) => a + b, 10));
try { [].values().reduce((a, b) => a + b); } catch (e) { console.log(e.name, e.message); }
console.log([1, 2].values().some(x => x > 1), [1, 2].values().every(x => x > 0), [1, 2].values().find(x => x > 1));
let s = 0; [1, 2].values().forEach(x => s += x); console.log(s);
try { [1].values().map(5); } catch (e) { console.log(e.name, e.message); }
try { [1].values().take(-1); } catch (e) { console.log(e.name, e.message); }
console.log([1, 2, 3].values().take(0).toArray());
class My extends Iterator { next() { return { value: 1, done: false }; } }
console.log(new My().take(1).toArray());
console.log(new Map([[1, 2]]).entries().map(e => e[0] + e[1]).toArray());
console.log("abc"[Symbol.iterator]().drop(1).toArray());
function* g() { yield 1; yield 2; yield 3; }
console.log(g().filter(x => x !== 2).toArray());
console.log([...[1, 2].values().map(x => x + 1)]);
console.log(Object.prototype.toString.call([1].values()));
