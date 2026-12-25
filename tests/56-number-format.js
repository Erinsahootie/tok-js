// Number.prototype.toFixed/toExponential/toPrecision
// (Test262 built-ins/Number/prototype/toFixed, toExponential,
// toPrecision). Rounding is on the exact binary value, ties
// to the larger digit string: 2.5.toFixed(0) = "3" and
// 0.125.toFixed(2) = "0.13" (exact ties), but
// 1.005.toFixed(2) = "1.00" and 2.675.toFixed(2) = "2.67"
// (the doubles sit just under the decimal tie). printf-style
// half-even rounding would fail the tie cases.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}

// name / length / descriptor: writable, non-enumerable,
// configurable, length 1 each
for (let name of ["toFixed", "toExponential", "toPrecision"]) {
  let f = Number.prototype[name];
  let d = Object.getOwnPropertyDescriptor(Number.prototype, name);
  console.log("desc", name, typeof f, f.name, f.length,
              d.value === f, d.writable, d.enumerable,
              d.configurable);
}
console.log("enum", JSON.stringify(Object.keys(Number.prototype)),
            Number.prototype.hasOwnProperty("toFixed"),
            (1).hasOwnProperty("toFixed"));
console.log("identity",
            Number.prototype.toFixed === Number.prototype.toExponential,
            Number.prototype.toFixed === (1).toFixed,
            Number.prototype.toPrecision === (1.5).toPrecision);

// toFixed basics, ties, and binary-just-under cases
for (let [x, d] of [[1.005, 2], [2.5, 0], [1.5, 0], [0.5, 0],
                    [-2.5, 0], [-1.5, 0], [0.125, 2], [0.375, 2],
                    [0.0625, 3], [2.675, 2], [1.335, 2], [0.15, 1],
                    [0.25, 1], [0.35, 1], [0.45, 1], [123.456, 2],
                    [123.454, 2], [9.999, 2], [99.995, 2], [0, 0],
                    [0, 2], [-0, 2], [-0.001, 2], [0.000001, 6],
                    [0.0000001, 6], [0.0000005, 6], [1e20, 2],
                    [1.23e20, 2], [123456789.123, 2],
                    [999999999999999900000, 2], [5e-324, 100],
                    [0.1, 20], [1 / 3, 10], [2 / 3, 0],
                    [1000000.5, 0], [0.000099999, 4]])
  t("fixed " + x + " " + d, () => x.toFixed(d));
t("fixed 1e21", () => (1e21).toFixed(2));
t("fixed -1e21", () => (-1e21).toFixed(2));
t("fixed max", () => Number.MAX_VALUE.toFixed(2));
t("fixed digits 100", () => (1.234).toFixed(100));
t("fixed digits 100 int", () => (123456789).toFixed(100));

// toExponential: explicit digits, shortest (undefined), zero
for (let [x, d] of [[12345, 2], [12345, 0], [0, 2], [0, 0],
                    [-0, 2], [0.000123, 2], [9.999, 2], [9.99, 1],
                    [1e21, 2], [5e-324, 2], [Number.MIN_VALUE, 3],
                    [Number.MAX_VALUE, 2], [1.005, 2], [2.5, 0],
                    [0.125, 1], [123456789, 100], [-987.65, 3]])
  t("exp " + x + " " + d, () => x.toExponential(d));
for (let x of [12345, 100, 120, 1, 0, -0, 0.000012345, 1e21,
               1.5, 123456789, 5e-324, -42.5])
  t("exp-undef " + x, () => x.toExponential());
t("exp-undef explicit", () => (12345).toExponential(undefined));

// toPrecision: significant digits, fixed/exponential threshold
// (exponential when exponent < -6 or >= precision)
for (let [x, p] of [[12345, 2], [12345, 5], [0, 3], [0, 1],
                    [-0, 3], [0.000123, 2], [9.999, 3], [123.456, 4],
                    [0.00001, 1], [0.000001, 1], [100, 2], [100, 5],
                    [1.234e-7, 2], [1.234e-6, 2], [1.234e-5, 2],
                    [123456, 6], [1234567, 6], [999999, 6],
                    [9999999, 6], [1234, 3], [123, 3], [9.99, 2],
                    [999, 2], [0.000009999, 2], [1e21, 3],
                    [5e-324, 2], [Number.MAX_VALUE, 3],
                    [0.1, 21], [2.5, 1], [0.125, 2], [-0.0001, 2],
                    [1.234, 100]])
  t("prec " + x + " " + p, () => x.toPrecision(p));
for (let x of [12345, 1.5, 0, -0, 1e21, 0.000001, NaN, Infinity])
  t("prec-undef " + x, () => x.toPrecision());
t("prec-undef explicit", () => (1.5).toPrecision(undefined));

// NaN / Infinity, including spec error order: toFixed
// range-checks digits before returning NaN/Infinity,
// toExponential/toPrecision return them first
for (let x of [NaN, Infinity, -Infinity]) {
  t("naninf fixed " + x, () => x.toFixed(2));
  t("naninf exp " + x, () => x.toExponential(2));
  t("naninf exp-undef " + x, () => x.toExponential());
  t("naninf prec " + x, () => x.toPrecision(2));
  t("naninf fixed101 " + x, () => x.toFixed(101));
  t("naninf exp101 " + x, () => x.toExponential(101));
  t("naninf prec0 " + x, () => x.toPrecision(0));
  t("naninf prec101 " + x, () => x.toPrecision(101));
}

// digits conversion: undefined/null/string/bool/object,
// truncation toward zero, NaN -> 0, range edges
for (let d of [undefined, null, "2", true, 2.9, -0.9, NaN,
               { valueOf: () => "2" },
               { valueOf: () => undefined }]) {
  t("digits fixed " + String(d), () => (1.234).toFixed(d));
  t("digits exp " + String(d), () => (1.234).toExponential(d));
  t("digits prec " + String(d), () => (1.234).toPrecision(d));
}
for (let d of [100, 100.9, 101, -1, -1.1, Infinity, -Infinity]) {
  t("range fixed " + d, () => (1.234).toFixed(d));
  t("range exp " + d, () => (1.234).toExponential(d));
  t("range prec " + d, () => (1.234).toPrecision(d));
}
t("range prec 0", () => (1).toPrecision(0));
t("range prec 0.9", () => (1).toPrecision(0.9));
t("range prec -0", () => (1).toPrecision(-0));
t("digits sym fixed", () => (1).toFixed(Symbol()));
t("digits sym prec", () => NaN.toPrecision(Symbol()));
t("digits bigint exp", () => (1).toExponential(2n));
t("digits throw", () =>
  (1).toFixed({ valueOf: () => { throw new RangeError("x"); } }));
t("digits throw nan exp", () =>
  NaN.toExponential({ valueOf: () => { throw new RangeError("y"); } }));

// this coercion: Number object and Number.prototype (+0) ok,
// everything else TypeError, checked before digits conversion
t("this obj", () => Number.prototype.toFixed.call(new Number(1.005), 2));
t("this obj exp", () =>
  Number.prototype.toExponential.call(new Number(12345), 2));
t("this obj prec", () =>
  Number.prototype.toPrecision.call(new Number(123.456), 4));
t("this proto fixed", () =>
  Number.prototype.toFixed.call(Number.prototype, 2));
t("this proto exp", () =>
  Number.prototype.toExponential.call(Number.prototype, 2));
t("this proto prec", () =>
  Number.prototype.toPrecision.call(Number.prototype, 2));
let bads = ["1", true, 1n, null, undefined, {},
            new String("1"), new Boolean(true),
            Object.create(Number.prototype)];
for (let i = 0; i < bads.length; i++) {
  let bad = bads[i];
  t("this bad fixed " + i, () =>
    Number.prototype.toFixed.call(bad, 2));
  t("this bad exp " + i, () =>
    Number.prototype.toExponential.call(bad, 2));
  t("this bad prec " + i, () =>
    Number.prototype.toPrecision.call(bad, 2));
}
t("this bad before digits", () =>
  Number.prototype.toFixed.call("x", Symbol()));
let detached = Number.prototype.toFixed;
t("detached", () => detached.call(2.5, 0));

// everyday site use: money / percentages
console.log("money", (19.99 * 3).toFixed(2), (0.1 + 0.2).toFixed(2),
            (1234.5678).toFixed(2), (-49.9).toFixed(2),
            (2.675).toFixed(2), (1.005).toFixed(2));
console.log("pct", (0.8567 * 100).toFixed(1) + "%",
            (1 / 3 * 100).toPrecision(4) + "%");

// deterministic sweep vs Node: varied magnitudes and digit
// counts across all three forms
let scales = [1e-9, 1e-6, 1e-3, 1, 1e3, 1e6, 1e9, 1e12, 1e15, 1e18];
let acc = "";
for (let i = 0; i < 600; i++) {
  let x = ((i * 2654435761) % 2000003 - 1000000) / 997 *
          scales[i % 10];
  let d = i % 12;
  acc += x.toFixed(d) + "|" + x.toExponential(d) + "|" +
         x.toPrecision(d + 1) + ";";
  if (i % 100 === 99) { console.log("sweep", i, acc); acc = ""; }
}
for (let i = 0; i < 200; i++) {
  let x = ((i * 1103515245 + 12345) % 2000000 - 1000000) /
          (1 + (i * 37) % 997);
  acc += x.toFixed(2) + "," + x.toPrecision(6) + ",";
  if (i % 50 === 49) { console.log("sweep2", i, acc); acc = ""; }
}
console.log("done");
