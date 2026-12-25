// early syntax errors: ?? mixing with &&/||, unary before **,
// duplicate parameters, legacy octal literals
function t(n, f) {
  try { console.log(n, JSON.stringify(f())) }
  catch (e) {
    console.log(n, "ERR", e.name,
      e.message.replace(/ at line \d+$/, ""))
  }
}
t("nullishOr", () => eval("null ?? 1 || 2"));
t("orNullish", () => eval("null || 1 ?? 2"));
t("nullishAnd", () => eval("null ?? 1 && 2"));
t("andNullish", () => eval("1 && 2 ?? 3"));
t("nullishParen", () => eval("(null ?? 1) || 2"));
t("nullishParenR", () => eval("null ?? (1 || 2)"));
t("nullishChain", () => eval("null ?? undefined ?? 3"));
t("orChain", () => eval("0 || false || 3"));
t("nullishBitwise", () => eval("null ?? 1 | 2"));
t("bitwiseNullish", () => eval("1 | 2 ?? 3"));
t("negLitExp", () => eval("-2 ** 2"));
t("negVarExp", () => eval("let x = 2; -x ** 2"));
t("typeofExp", () => eval("typeof 2 ** 2"));
t("notExp", () => eval("!true ** 2"));
t("voidExp", () => eval("void 0 ** 2"));
t("parenNegExp", () => eval("(-2) ** 2"));
t("negParenExp", () => eval("-(2 ** 2)"));
t("rightUnaryExp", () => eval("2 ** -2"));
t("incExp", () => eval("let x = 2; ++x ** 2"));
t("postIncExp", () => eval("let x = 2; x++ ** 2"));
t("dupSloppy", () => eval("function f(a, a) { return a } f(1, 2)"));
t("dupSloppy3", () => eval("function f(a, b, a) { return [a, b] } f(1, 2, 3)"));
t("dupStrict", () => eval("'use strict'; function f(a, a) {} 1"));
t("dupStrictBody", () => eval("function f(a, a) { 'use strict'; } 1"));
t("dupDefault", () => eval("function f(a, a = 1) {} 1"));
t("dupRest", () => eval("function f(a, ...a) {} 1"));
t("dupPattern", () => eval("function f({ a }, a) {} 1"));
t("dupArrow", () => eval("((a, a) => a)(1, 2)"));
t("dupMethod", () => eval("({ m(a, a) {} })"));
t("dupGen", () => eval("(function* (a, a) {})"));
t("dupAsync", () => eval("(async function (a, a) {})"));
t("dupClassCtor", () => eval("class C { constructor(a, a) {} } 1"));
t("octal", () => eval("010"));
t("octal00", () => eval("00"));
t("leadingZeroDec", () => eval("08"));
t("leadingZeroDec2", () => eval("019"));
t("octalStrict", () => eval("'use strict'; 010"));
t("leadingZeroStrict", () => eval("'use strict'; 08"));
t("octalFnStrict", () => eval("function f() { 'use strict'; return 010 } f()"));
t("octalFnSloppy", () => eval("function f() { return 010 } f()"));
t("octalClass", () => eval("class C { m() { return 010 } } new C().m()"));
t("octalParamDefaultStrict", () =>
  eval("function f(a = 010) { 'use strict'; return a } f()"));
t("octalFraction", () => eval("0123.5"));
t("octalExponent", () => eval("01e2"));
t("octalBigInt", () => eval("010n"));
t("zeroFloat", () => eval("0.5"));
t("zeroHex", () => eval("0x10"));
