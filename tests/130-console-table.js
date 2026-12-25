// console.table Node shape: Unicode box borders, (index)
// column, Values column for primitives/plain objects,
// (iteration index)/Key for Map, quoted strings, missing
// cells blank vs explicit undefined, columns filter.
console.table([{ a: 1, b: "x" }, { a: 22 }]);
console.table({ a: 1, b: 2 });
console.table([1, 2, 3]);
console.table([["a", "b"], ["c", "d"]]);
console.table([{ a: { x: 1 }, b: [1, 2] }]);
console.table(new Map([["k", { a: 1 }], ["j", { a: 2 }]]));
console.table(new Set([{ a: 1 }, { a: 2 }]));
console.table([{ a: 1, b: 2 }, { a: 3, b: 4 }], ["b"]);
console.table([]);
console.table({});
console.table("hi");
console.table(null);
console.table([{ name: "é", v: 1 }, { name: "longer", v: 22 }]);
console.table([{ a: undefined, b: null, c: true, d: 10n }]);
console.table({ x: { a: 1, b: 2 }, y: { a: 3 } });
console.table([{ a: 1 }, { b: 2 }, { a: 3, b: 4 }]);
console.table(new Map([["a", 1], ["b", 2]]));
console.table(new Set([1, 2]));
console.table([undefined, null]);
console.table([{ a: "line\nbreak" }]);
