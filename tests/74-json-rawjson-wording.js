// JSON.rawJSON SyntaxError wording matches V8 classes:
// parser messages for malformed primitives, generic
// Invalid value for trailing junk / whitespace.
const bad = ["", " ", "\t", " 1", "1 ", "true ", "{", "[", "+1", ".5",
  "01", "00", "-01", "00.5", "1.", "0.", "1.x", "1.e3", "1..2",
  "1e", "1e+", "1e+x", "-", "-.5", "-Infinity", "--1", "- 1",
  "NaN", "Infinity", "undefined", "NaNx", "abc", "x",
  "tru", "fals", "nul", "t", "f", "n", "trux", "nulx", "falsx",
  "truex", "falsey", "nullx", '"a"x', '"a" ', "123x", "0x10", "1a",
  "1.2.3", "-0x", '"abc', '"a\\', '"a\\x"', '"a\\u12"', '"a\\uzzzz"',
  '"a\\u12g4"', '"a\tb"', '"a\nb"', "x".repeat(50), "x".repeat(20)];
for (const s of bad) {
  try { JSON.rawJSON(s); console.log(JSON.stringify(s), "NO THROW"); }
  catch (e) { console.log(JSON.stringify(s), e.name, e.message); }
}
const good = ['"a\\u0041"', '"a\\n\\t\\\\\\""', '"\\/"', "0", "-0",
  "1.5e-3", "true", "false", "null", '""'];
for (const s of good) {
  const r = JSON.rawJSON(s);
  console.log(JSON.stringify(s), JSON.stringify(r),
    JSON.stringify({ v: r }));
}
