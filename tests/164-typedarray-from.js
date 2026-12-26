// Round 164 (Test262 %TypedArray%.from): array-like sources
// read every index (holes become undefined for the mapFn).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("array-like map", () =>
  Array.from(Uint8Array.from({ length: 3 }, (_, i) => i + 1)));
t("array-like values", () =>
  Array.from(Uint8Array.from({ length: 3, 0: 9, 2: 7 })));
t("array-like fractional length", () =>
  Array.from(Uint8Array.from({ length: 2.9, 0: 1, 1: 2, 2: 3 })));
t("iterable", () => Array.from(Uint8Array.from(new Set([1, 2]))));
t("string map", () =>
  Array.from(Uint8Array.from("ab", c => c.charCodeAt(0))));
t("typed source map", () =>
  Array.from(Uint16Array.from(new Uint8Array([1, 2]), x => x * 3)));
t("thisArg", () =>
  Array.from(Uint8Array.from([1], function (x) {
    return x + this.add;
  }, { add: 10 })));
t("null source", () => Uint8Array.from(null));
t("undefined source", () => Uint8Array.from(undefined));
t("bigint kind", () =>
  Array.from(BigInt64Array.from({ length: 2 }, (_, i) => BigInt(i + 1)),
    String));
