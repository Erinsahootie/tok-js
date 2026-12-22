// Binary Unicode properties (X chunk c9312: Sentence_Terminal
// was "Invalid property name", killing the module).
console.log(/^\p{Sentence_Terminal}$/u.test("."), /^\p{STerm}$/u.test("!"),
            /^\p{Sentence_Terminal}$/u.test("a"));
console.log(/^\p{Terminal_Punctuation}$/u.test("."), /^\p{Term}$/u.test(","));
console.log(/^\p{Emoji}$/u.test("\u{1F600}"), /^\p{Emoji_Presentation}$/u.test("\u{1F600}"),
            /^\p{Extended_Pictographic}$/u.test("\u{1F600}"));
console.log(/^\p{Regional_Indicator}$/u.test("\u{1F1E6}"),
            /^\p{Emoji_Modifier}$/u.test("\u{1F3FD}"));
console.log(/^\p{Hex_Digit}$/u.test("f"), /^\p{ASCII_Hex_Digit}$/u.test("f"),
            /^\p{ASCII_Hex_Digit}$/u.test("\u{FF46}"));
console.log(/^\p{Math}$/u.test("+"), /^\p{Dash}$/u.test("-"),
            /^\p{Quotation_Mark}$/u.test('"'));
console.log(/^\p{Grapheme_Extend}$/u.test("\u{0301}"),
            /^\p{Grapheme_Base}$/u.test("a"),
            /^\p{Case_Ignorable}$/u.test("'"), /^\p{Cased}$/u.test("A"));
console.log(/^[\p{Sentence_Terminal}]+$/u.test(".!?"),
            /^[^\p{Sentence_Terminal}]+$/u.test("abc"));
console.log("end.".match(/\p{Sentence_Terminal}$/u)[0]);
try { new RegExp("\\p{Other_Alphabetic}", "u"); console.log("no-throw"); }
catch (e) { console.log(e.name); }
