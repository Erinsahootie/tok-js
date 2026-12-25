// Round 140 (Test262 built-ins/RegExp Annex B): escapes
// without the u/v flag -- \u{41} is the identity escape
// \u with a {41} quantifier, \p/\k are identity escapes,
// short \x/\u are literal, octal escapes work; with u/v
// the same forms are SyntaxErrors where Node says so.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("u-brace non-u not A", () => /\u{41}/.test("A"));
t("u-brace non-u quantifier", () =>
  /\u{41}/.test("u".repeat(41)));
t("u-brace non-u too few", () =>
  /\u{41}/.test("u".repeat(40)));
t("u-brace u", () => /\u{41}/u.test("A"));
t("u-brace range non-u", () =>
  [/u{2,3}/.test("uu"), /\u{2,3}/.test("uuu"),
   /\u{2,3}/.test("u")]);
t("p non-u literal", () => [/\p{L}/.test("p{L}"),
                             /\p{L}/.test("a")]);
t("k non-u literal", () => /\k<x>/.test("k<x>"));
t("identity escape letter", () => /\a/.test("a"));
t("identity escape letter u", () => eval("/\\a/u.test('a')"));
t("identity escape slash", () => /\//.test("/"));
t("octal escape", () => /\101/.test("A"));
t("octal escape u", () => eval("/\\101/u.test('A')"));
t("octal in class", () => /[\101]/.test("A"));
t("backref vs octal", () => /(a)\1/.test("aa"));
t("control escape", () => [/\cA/.test("\x01"),
                             /\cA/u.test("\x01")]);
t("x short literal", () => [/\x4/.test("x4"),
                             /\x4/.test("\x04")]);
t("x full", () => /\x41/.test("A"));
t("u short literal", () => [/\u41/.test("u41"),
                             /\u41/.test("A")]);
t("u full", () => /A/.test("A") && /\u0041/.test("A"));
t("identity escape class range", () =>
  /[\a-\e]/.test("b"));
t("escape quantifier braces literal", () =>
  [/a{,5}/.test("a{,5}"), /a{x}/.test("a{x}"),
   /a{1,2}?/.test("aa")]);
t("lone brace quantifier", () => eval("/{5}/.test('{5}')"));
t("lone bracket", () => /\]/.test("]"));
t("escape dot", () => [/\./.test("."), /\./.test("a")]);
t("constructor form", () =>
  [new RegExp("\\u{41}").test("u".repeat(41)),
   new RegExp("\\u{41}", "u").test("A")]);
