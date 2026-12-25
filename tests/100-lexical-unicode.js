// Round 100: Unicode whitespace/identifiers, numeric
// separators, octal escapes in strict mode, super outside
// a method.
function t(n, code) {
  try { console.log(n, JSON.stringify(eval(code))); }
  catch (e) {
    console.log(n, "ERR", e.name,
      e.message.replace(/ at line \d+$/, ""));
  }
}
t("nbsp", "let\u00a0x = 1; x");
t("bom", "\ufefflet x = 1; x");
t("lineSep", "let x = 1;\u2028x");
t("paraSep", "let x = 1;\u2029x");
t("ideographic", "let\u3000x = 1; x");
t("ogham", "let\u1680x = 1; x");
t("vtFf", "let\vx\f= 1; x");
t("zwsp", "let\u200bx = 1");
t("cafe", "let café = 3; café");
t("combiningPart", "let a\u0301 = 3; a\u0301");
t("combiningFirst", "let \u0301a = 3");
t("zwnjPart", "let a\u200c = 3; a\u200c");
t("zwjPart", "let a\u200d = 3; a\u200d");
t("arabicDigitPart", "let a\u0661 = 3; a\u0661");
t("emojiIdent", "let \u{1F600} = 4");
t("emojiEscapeIdent", "let \\u{1F600} = 4");
t("emojiProp", "({ \u{1F600}: 1 })");
t("copyProp", "({ \u00a9: 1 })");
t("underscoreEmoji", "let _\u{1F600} = 1");
t("greek", "let \u03b1\u03b2 = 5; \u03b1\u03b2");
t("cjk", "let \u53d8\u91cf = 6; \u53d8\u91cf");
t("privateEmoji", "class A { #\u{1F600} = 1 }");
t("sepOk", "1_000_000 + 0xFF_FF + 0b1010_1010 + 1_0.5_5 + 1e1_0");
t("sepBigInt", "1_000n.toString()");
t("sepDouble", "1__000");
t("sepTrail", "1000_");
t("sepDot", "1_.5");
t("sepDot2", "1._5");
t("sepHexLead", "0x_FF");
t("sepHexTrail", "0xFF_");
t("sepExp", "1_e10");
t("sepExp2", "1e_10");
t("sepExpTrail", "1e10_");
t("sepBigIntBad", "1__000n");
t("sepBinBad", "0b1__0");
t("octalSloppy", "'\\101'");
t("octalStrict", "'use strict'; '\\101'");
t("octalStrictFn", "function f() { 'use strict'; return '\\101'; } f()");
t("octalParamDefault", "function f(a = '\\101') { 'use strict'; return a; } f()");
t("octalClass", "class A { m() { return '\\101'; } } new A().m()");
t("octalKeyStrict", "'use strict'; ({ '\\101': 1 })");
t("nullEscape", "'\\0'.charCodeAt(0)");
t("nullEscapeStrict", "'use strict'; '\\0'.charCodeAt(0)");
t("escape8Sloppy", "'\\8\\9'");
t("escape8Strict", "'use strict'; '\\8'");
t("escape9StrictFn", "function f() { 'use strict'; return '\\9'; } f()");
t("superAlone", "super");
t("superProp", "super.x");
t("superCall", "super()");
t("superIndex", "super[1]");
t("superKey", "({ super: 1 }).super");
t("superMember", "let o = {}; o.super = 1; o.super");
t("superClass", "class A { x() { return 1; } } " +
  "class B extends A { x() { return super.x() + 1; } } new B().x()");
