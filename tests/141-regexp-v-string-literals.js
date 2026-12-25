// Round 141 (Test262 built-ins/RegExp v flag): \q{...}
// string literals in unicodeSets character classes --
// multi-code-point strings as class members, alternation,
// mixing with single chars, quantifiers, set operations,
// and the negated-class SyntaxError.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
const rx = (src, flags) => new RegExp(src, flags || "v");
t("string literal", () => [
  rx("[\\q{ab}]").test("ab"),
  rx("[\\q{ab}]").test("a"),
  rx("[\\q{ab}]").exec("xabx").index
]);
t("alternation", () => [
  rx("[\\q{ab|cd}]").test("cd"),
  rx("[\\q{ab|cd}]").test("ab"),
  rx("[\\q{ab|cd}]").test("ad")
]);
t("mixed with chars", () => [
  rx("[x\\q{ab}]").test("x"),
  rx("[x\\q{ab}]").test("ab"),
  rx("[x\\q{ab}]").test("a")
]);
t("quantifier", () => [
  rx("[\\q{ab}]+").exec("ababab")[0],
  rx("[\\q{ab}]{2}").test("abab"),
  rx("[\\q{ab}]?").test("")
]);
t("negated class error", () => rx("[^\\q{ab}]"));
t("single char string", () => [
  rx("[\\q{a}]").test("a"),
  rx("[\\q{a}]").test("b")
]);
t("empty string alternative", () => [
  rx("[\\q{|ab}]").test(""),
  rx("[\\q{|ab}]").test("ab")
]);
t("escaped pipe", () => [
  rx("[\\q{a\\|b}]").test("a|b"),
  rx("[\\q{a\\|b}]").test("a")
]);
t("unicode escape in string", () =>
  rx("[\\q{\\u{41}b}]").test("Ab"));
t("emoji string", () => [
  rx("[\\q{😀😀}]").test("😀😀"),
  rx("[\\q{😀😀}]").test("😀")
]);
t("case insensitive", () => [
  rx("[\\q{Ab}]", "vi").test("aB"),
  rx("[\\q{Ab}]", "vi").test("AB")
]);
t("set subtraction with strings", () => [
  rx("[[\\q{ab|cd}]--[\\q{cd}]]").test("ab"),
  rx("[[\\q{ab|cd}]--[\\q{cd}]]").test("cd")
]);
t("set intersection with strings", () => [
  rx("[[\\q{ab|cd}]&&[\\q{cd|ef}]]").test("cd"),
  rx("[[\\q{ab|cd}]&&[\\q{cd|ef}]]").test("ab")
]);
t("nested class with strings", () => [
  rx("[[\\q{ab}][xy]]").test("ab"),
  rx("[[\\q{ab}][xy]]").test("x")
]);
t("replace with string class", () =>
  "xabxcdx".replace(rx("[\\q{ab|cd}]", "gv"), "-"));
t("split with string class", () =>
  "aabbc".split(rx("[\\q{ab}]")));
t("matchAll string class", () =>
  [..."abxab".matchAll(rx("[\\q{ab}]", "gv"))]
    .map(m => m.index));
t("q outside class v", () => rx("\\q{ab}"));
t("q in u class", () => rx("[\\q{ab}]", "u"));
t("q non-v class literal", () => /[\q{ab}]/.test("q"));
t("double punct v error", () => rx("[--]"));
t("class range v", () => [
  rx("[a-z]").test("m"),
  rx("[[a-z]--[aeiou]]").test("b"),
  rx("[[a-z]--[aeiou]]").test("e")
]);
