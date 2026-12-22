// ES2025 Set methods + Promise.withResolvers/try +
// Object/Map.groupBy + RegExp.escape.
console.log([...new Set([1, 2]).union(new Set([2, 3]))].join(","));
console.log([...new Set([1, 2, 3]).intersection(new Set([3, 1]))].join(","));
console.log([...new Set([1, 2, 3]).difference(new Set([2]))].join(","));
console.log([...new Set([1, 2]).symmetricDifference(new Set([2, 3]))].join(","));
console.log(new Set([1]).isSubsetOf(new Set([1, 2])),
            new Set([1, 2]).isSupersetOf(new Set([1])),
            new Set([1]).isDisjointFrom(new Set([2])));
console.log([...new Set([1]).union({
  size: 2, has: x => x === 2, keys: () => [2][Symbol.iterator]()
})].join(","));
console.log(Set.prototype.union.length, Promise.withResolvers.length);
console.log(JSON.stringify(Object.groupBy([1, 2, 3, 4],
  x => x % 2 ? "odd" : "even")));
const m = Map.groupBy([1, 2, 3], x => x % 2);
console.log([...m.keys()].join(","), m.get(1).join(","));
console.log(Object.getPrototypeOf(Object.groupBy([1], x => "a")));
console.log(RegExp.escape("a.b*c"), RegExp.escape("1a"),
            RegExp.escape("a b"));
const wr = Promise.withResolvers();
wr.resolve(7);
wr.promise.then(v => console.log("wr", v));
Promise.try((a, b) => a + b, 2, 3).then(v => console.log("try", v));
Promise.try(() => { throw new Error("x"); })
  .catch(e => console.log("try-reject", e.message));
