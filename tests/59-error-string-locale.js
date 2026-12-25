// Error.prototype.toString, String.prototype.localeCompare,
// trimLeft/trimRight Annex B aliases
// (Test262 built-ins/Error/prototype/toString,
// built-ins/String/prototype/localeCompare, trimLeft).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
for (let [o, k] of [[Error.prototype, "toString"],
                    [String.prototype, "localeCompare"],
                    [String.prototype, "trimLeft"],
                    [String.prototype, "trimRight"]]) {
  let f = o[k];
  let d = Object.getOwnPropertyDescriptor(o, k);
  console.log("desc", k, typeof f, f.name, f.length,
              d.writable, d.enumerable, d.configurable);
}
console.log("identity",
  String.prototype.trimLeft === String.prototype.trimStart,
  String.prototype.trimRight === String.prototype.trimEnd,
  Error.prototype.toString === Object.prototype.toString);

// Error.prototype.toString
t("err msg", () => new Error("m").toString());
t("err empty", () => new Error().toString());
t("err type", () => new TypeError("bad").toString());
t("err range", () => new RangeError().toString());
t("err name empty", () => {
  let e = new Error("m"); e.name = ""; return e.toString();
});
t("err both empty", () => {
  let e = new Error(); e.name = ""; return e.toString();
});
t("err custom", () =>
  Error.prototype.toString.call({ name: "N", message: "M" }));
t("err bare obj", () => Error.prototype.toString.call({}));
t("err undef fields", () =>
  Error.prototype.toString.call(
    { name: undefined, message: undefined }));
t("err num fields", () =>
  Error.prototype.toString.call({ name: 5, message: 6 }));
t("err null", () => Error.prototype.toString.call(null));
t("err undef", () => Error.prototype.toString.call(undefined));
t("err num", () => Error.prototype.toString.call(5));
t("err str", () => Error.prototype.toString.call("x"));
t("err bool", () => Error.prototype.toString.call(true));
t("err proto", () => Error.prototype.toString());
t("err string conv", () => String(new Error("boom")));

// localeCompare (sign only; no Intl collation tables)
for (let [a, b] of [["a", "b"], ["b", "a"], ["a", "a"],
                    ["", "a"], ["a", ""], ["", ""],
                    ["apple", "banana"], ["Apple", "apple"],
                    ["apple", "Apple"], ["a", "B"], ["A", "a"],
                    ["10", "2"], ["ä", "z"], ["z", "ä"],
                    ["é", "e"], ["e", "é"], ["å", "a"],
                    ["a", "å"], ["ß", "s"], ["cat", "cats"]])
  t("loc " + a + " " + b, () => Math.sign(a.localeCompare(b)));
t("loc num this", () =>
  Math.sign(String.prototype.localeCompare.call(10, 2)));
t("loc null this", () =>
  String.prototype.localeCompare.call(null, "a"));
t("loc undef this", () =>
  String.prototype.localeCompare.call(undefined, "a"));

// trimLeft/trimRight
t("trimLeft", () => "  x  ".trimLeft());
t("trimRight", () => "  x  ".trimRight());
t("trimLeft tabs", () => "\t\n x".trimLeft());
t("trimRight tabs", () => "x \t\n".trimRight());
console.log("done");
