// Round 110: StringToNumber grammar (Test262
// Number(string) / unary +): unsigned 0b/0o/0x integers with
// exact rounding, full StrWhiteSpace trimming, strict decimal
// shape (sign, Infinity word, dot/exponent), everything else
// NaN (signed hex, trailing junk, separators, bare sign/dot).
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
for (let s of ["0b11", "0o17", "0x1F", " 0b11 ", "+0x10", "-0x10",
  "0b2", "0o8", "1e3", ".5", "5.", "5.e3", ".5e-2", "+ .5",
  "Infinity", "-Infinity", "+Infinity", "infinity",
  "Infinityjunk", "Ixxxxxxx", "1_000", "  ", "\t\n 42 \r",
  "\u00A042\u00A0", "\uFEFF42", "\u202842\u2029", "0Xff",
  "00x10", "0b", "0x", "1e", "1e+", ".e3", "08", "0.5e2",
  " 0x10abc", "0x10g", "123abc", "1-2", "1.2.3", "+", "-",
  ".", "+5", "1e999", "1e-999", "9007199254740993", "0.1",
  "0b1111111111111111111111111111111111111111111111111111111111111111",
  "0xFFFFFFFFFFFFFFFFF", "0o777777777777777777777"]) {
  t("Number " + JSON.stringify(s), () => Number(s));
}
t("neg zero", () => Object.is(Number("-0"), -0) &&
  Object.is(+"-0", -0) && Object.is(Number("0"), 0));
t("unary", () => [+"0b11", +"0o10", -"0x10", +""]);
t("globals", () => [isNaN("0b11"), isFinite("0x10"),
  isFinite("Infinity"), isNaN("1e")]);
t("object", () => Number(new String("0b11")));
t("arith", () => ["0b11" * 2, "0x10" - 1, " 3 " * "0o10",
  "0b11" + 1]);
t("parseFloat unchanged", () => [parseFloat("0x10"),
  parseFloat("3.5junk"), parseFloat(".5e2x")]);
t("parseInt unchanged", () => [parseInt("0x10"),
  parseInt("0b11")]);
console.log("done");
