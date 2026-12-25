// util.inspect options: maxArrayLength/maxStringLength,
// sorted, colors, getters, numericSeparator, breakLength
// wrapping with array column grouping, compact modes,
// WeakMap/ArrayBuffer/DataView shapes, formatWithOptions,
// %d/%i BigInt. Honest limits: engine console.log inspect
// still prints long values on one line (no breakLength
// there); array grouping column count is approximated for
// exotic entry shapes.
const u = require("util");
function show(v, o) { console.log(u.inspect(v, o)); }
show([1, 2, 3, 4, 5], { maxArrayLength: 2 });
show([1, 2, 3], { maxArrayLength: 0 });
show([1, 2, 3], { maxArrayLength: null });
show(new Uint8Array([1, 2, 3, 4]), { maxArrayLength: 2 });
show(new Map([[1, 2], [3, 4]]), { maxArrayLength: 1 });
show(new Set([1, 2, 3]), { maxArrayLength: 1 });
show("hello world", { maxStringLength: 5 });
show("hello", { maxStringLength: 5 });
show({ b: 2, a: 1 }, { sorted: true });
show({ b: { d: 4, c: 3 }, a: 1 }, { sorted: true });
show({ b: 2, a: 1 }, { sorted: (x, y) => (y < x ? -1 : 1) });
show({ a: 1 }, { colors: true });
show("x", { colors: true });
show(1, { colors: true });
show(true, { colors: true });
show(null, { colors: true });
show(undefined, { colors: true });
show(10n, { colors: true });
show(Symbol("s"), { colors: true });
show(/re/g, { colors: true });
show(new Date(0), { colors: true });
show(function foo() {}, { colors: true });
show({ a: "x", b: [1] }, { colors: true });
show(1234567, { numericSeparator: true });
show({ a: 1234567 }, { numericSeparator: true });
show(1234.5678, { numericSeparator: true });
show({ get a() { return 1; } });
show({ get a() { return 1; } }, { getters: true });
show({ get a() { return 1; }, set a(v) {} }, { getters: true });
show({ aaaaaaaaaaaaaaaaaaaa: 1, bbbbbbbbbbbbbbbbbbbb: 2,
       cccccccccccccccccccc: 3 });
show({ aaaaaaaaaaaaaaaaaaaa: 1, bbbbbbbbbbbbbbbbbbbb: 2,
       cccccccccccccccccccc: 3 }, { breakLength: Infinity });
show({ a: 1, b: 2 }, { breakLength: 10 });
show({ a: { aaaaaaaaaaaaaaaaaaaa: 1, bbbbbbbbbbbbbbbbbbbb: 2,
            cccccccccccccccccccc: 3 } });
show({ aaaaaaaaaaaaaaaaaaaa: { bbbbbbbbbbbbbbbbbbbb: 1,
                                cccccccccccccccccccc: 2 } });
show([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
      17, 18, 19, 20]);
show([1, 2, 3, 4, 5, 6, 7]);
show([1, 200, 3, 4000, 5, 6, 7, 8]);
show(["a", "bb", "ccc", "dddd", "e", "ff", "ggg", "hhhh"]);
show([[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12],
      [13, 14], [15, 16]]);
show(new Map([["aaaaaaaaaaaaaaaaaaaa", 1],
              ["bbbbbbbbbbbbbbbbbbbb", 2],
              ["cccccccccccccccccccc", 3]]));
show({ a: 1, b: 2 }, { compact: false });
show({ a: { b: 1 }, c: 2 }, { compact: false });
show([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
      17, 18, 19, 20], { compact: true });
show(new WeakMap());
show(new WeakSet());
show(new ArrayBuffer(4));
show(new DataView(new ArrayBuffer(4)));
console.log(u.formatWithOptions({ colors: true }, "%O", { a: 1 }));
console.log(u.formatWithOptions({ depth: 0 }, "%O",
                                { a: { b: 1 } }));
console.log(u.format("%d %i %f", 10n, 10n, 10n));
console.log(JSON.stringify(u.inspect.defaultOptions));
console.log(u.inspect.colors.yellow, u.inspect.styles.number);
const custom = { [u.inspect.custom]() { return "CUSTOM"; } };
console.log(u.inspect(custom));
console.log(u.inspect(custom, { customInspect: false }));
console.dir({ aaaaaaaaaaaaaaaaaaaa: 1, bbbbbbbbbbbbbbbbbbbb: 2,
              cccccccccccccccccccc: 3 });
