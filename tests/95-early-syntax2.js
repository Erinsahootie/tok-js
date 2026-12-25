// Duplicate __proto__, const initializer, single-statement
// lexical declarations, label/break/continue wording.
function t(label, src) {
  try { console.log(label, "=>", eval(src)); }
  catch (e) {
    console.log(label, "ERR", e.constructor.name + ": " +
      e.message.replace(/ at line \d+$/, ""));
  }
}
t("dup proto", "({__proto__: null, __proto__: null})");
t("dup proto string key", "({'__proto__': null, __proto__: null})");
t("proto computed ok", "Object.getPrototypeOf({__proto__: null, ['__proto__']: null})");
t("proto method ok", "({__proto__() { return 1; }, __proto__: null}).__proto__()");
t("proto shorthand ok", "let __proto__ = 5; ({__proto__}).__proto__");
t("const no init", "const a;");
t("const second no init", "const a = 1, b;");
t("const for no init", "for (const a;;) break");
t("const for-of ok", "let s = 0; for (const a of [1, 2]) s += a; s");
t("const for-in ok", "let s = ''; for (const k in {a: 1}) s += k; s");
t("let if body", "if (1) let a = 1");
t("const if body", "if (1) const a = 1");
t("let else body", "if (0) {} else let a = 1");
t("let while body", "while (0) let a = 1");
t("let do body", "do let a = 1; while (0)");
t("let for body", "for (;;) { break; } for (let i = 0; i < 1; i++) let a = 1");
t("class if body", "if (1) class A {}");
t("let label body", "x: let a = 1");
t("let block ok", "if (1) { let a = 1; a }");
t("function if sloppy", "if (1) function f() { return 3; } f()");
t("function if strict", "'use strict'; if (1) function f() {}");
t("var if body ok", "if (1) var a = 4; a");
t("break outside", "break");
t("continue outside", "continue");
t("break in switch ok", "switch (1) { case 1: break; } 'ok'");
t("continue in switch", "switch (1) { case 1: continue; }");
t("label dup", "x: x: 1");
t("label unknown", "break zzz");
t("continue unknown", "while (0) { continue zzz; }");
t("continue nonloop label", "x: { continue x; }");
t("label loop ok", "let i = 0; x: while (i < 3) { i++; continue x; } i");
console.log("done");
