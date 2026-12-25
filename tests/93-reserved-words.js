// Reserved words as binding names + invalid LHS (round 93).
// SyntaxError messages carry tok-js's " at line N" suffix on
// parse errors; strip it for the differential comparison.
function t(label, src) {
  try { console.log(label, "=>", eval(src)); }
  catch (e) {
    console.log(label, "ERR", e.constructor.name + ": " +
      e.message.replace(/ at line \d+$/, ""));
  }
}
t("let class", "let class = 1");
t("var if", "var if = 1");
t("function new", "function new() {}");
t("param delete", "(function(delete) {})");
t("var enum", "var enum = 1");
t("let enum", "let enum = 1");
t("class enum", "class enum {}");
t("catch class", "try {} catch (class) {}");
t("destructure shorthand class", "let {class} = {class: 1}");
t("array pattern if", "let [if] = [1]");
t("property class ok", "({class: 1}).class");
t("method if ok", "({if() { return 2; }}).if()");
t("var let sloppy", "var let = 1; let");
t("let assign sloppy", "var let = 1; let = 2; let");
t("let expr sloppy", "var let = 3; let + 1");
t("let let", "let let = 1");
t("const let", "const let = 1");
t("for let let", "for (let let of []) {}");
t("for var let", "for (var let of [7]) let");
t("function let sloppy", "function let() { return 4; } let()");
t("param let sloppy", "(function(let) { return let; })(5)");
t("arrow let sloppy", "((let) => let)(6)");
t("catch let sloppy", "try { throw 7; } catch (let) { let }");
t("var static sloppy", "var static = 1; static");
t("let static sloppy", "let static = 2; static");
t("var yield sloppy", "var yield = 3; yield");
t("let yield sloppy", "let yield = 4; yield");
t("var implements sloppy", "var implements = 5; implements");
t("var await sloppy", "var await = 6; await");
t("let await sloppy", "let await = 7; await");
t("strict var let", "'use strict'; var let = 1");
t("strict var static", "'use strict'; var static = 1");
t("strict var yield", "'use strict'; var yield = 1");
t("strict var implements", "'use strict'; var implements = 1");
t("strict var private", "'use strict'; var private = 1");
t("strict let static", "'use strict'; let static = 1");
t("strict function let", "'use strict'; function let() {}");
t("strict param let", "'use strict'; (function(let) {})");
t("fn directive param yield", "(function(yield) { 'use strict'; })");
t("fn directive name static", "(function static() { 'use strict'; })");
t("class let", "class let {}");
t("class static", "class static {}");
t("class yield", "class yield {}");
t("strict var eval", "'use strict'; var eval = 1");
t("strict var arguments", "'use strict'; var arguments = 1");
t("strict let eval", "'use strict'; let eval = 1");
t("strict catch eval", "'use strict'; try {} catch (eval) {}");
t("strict eval assign", "'use strict'; eval = 1");
t("strict arguments assign", "'use strict'; arguments = 1");
t("strict eval compound", "'use strict'; eval += 1");
t("strict destructure eval", "'use strict'; ({a: eval} = {a: 1})");
t("invalid assign number", "1 = 2");
t("invalid assign expr", "let a, b; a + b = 1");
t("invalid assign this", "this = 1");
t("invalid assign null", "null = 1");
t("invalid prefix inc", "++1");
t("invalid postfix inc", "1++");
t("strict for-of eval", "'use strict'; for (eval of []) {}");
t("var eval sloppy", "var eval = 1; eval");
console.log("survived");
