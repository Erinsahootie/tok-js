// Round 113: String.prototype.localeCompare beyond Latin-1
// (WPT/Test262): sign-only ICU root/en-like multi-level
// collation -- primary base letters (canonical
// decomposition), secondary accents/variants, tertiary
// case/form. No Intl: locale/options ignored. Han is
// code-point order and unlisted scripts sort after Han;
// no locale-specific rules (Swedish, numeric collation).
function s(a, b) { return Math.sign(a.localeCompare(b)); }
function t(label, pairs) {
  console.log(label, pairs.map(([a, b]) => s(a, b)).join(","));
}
// Latin Extended sorts with its base letter, not after z
t("latin ext", [["\u0101", "a"], ["\u0101", "\u0100"],
  ["\u0100", "b"], ["\u0105", "b"], ["\u0107", "d"],
  ["\u0142", "m"], ["\u0161", "t"], ["\u01df", "a"],
  ["\u1ebf", "e"], ["\u1ebf", "f"]]);
console.log("sort", ["\u017e", "\u0161", "\u010d", "c", "z",
  "s", "\u00e9", "e", "a", "\u0105"]
  .sort((x, y) => x.localeCompare(y)).join(","));
// combining equivalence + accent secondary order
t("accents", [["e\u0301", "\u00e9"], ["\u00e0", "\u00e1"],
  ["\u00e1", "\u00e2"], ["\u00e2", "\u00e3"],
  ["\u00e3", "\u00e4"], ["\u00e4", "\u00e5"],
  ["\u00e5", "\u0101"], ["\u0101", "\u0103"],
  ["\u0103", "\u0105"], ["\u0105", "\u00e6"],
  ["\u00e9", "\u00e8"], ["\u00eb", "\u0113"],
  ["\u0113", "\u0115"], ["\u0119", "\u011b"],
  ["a\u0301\u0300", "\u00e0"], ["a\u0301\u0300", "\u00e1"],
  ["\u1eb9", "\u1ebb"], ["\u1ebb", "\u1ebd"],
  ["\u1ebd", "\u1ebf"], ["\u1eda", "\u1edc"]]);
// expansions: ligatures secondary, digraphs tertiary,
// thorn primary-sub
t("expand", [["\u00e6", "ae"], ["\u00e6", "ad"],
  ["\u00e6", "af"], ["\u0153", "oe"], ["\u00df", "ss"],
  ["\u00df", "sr"], ["\u0133", "ij"], ["\ufb00", "ff"],
  ["\u01f3", "dz"], ["\u01f3", "d\u017a"],
  ["\u01c6", "d\u017e"], ["\u01c9", "lj"],
  ["\u01cc", "nj"], ["\u00fe", "th"], ["\u00fe", "tha"],
  ["\u00c6", "AE"], ["\u1e9e", "SS"], ["\u1e9e", "\u00df"],
  ["\u01c5", "D\u017e"], ["\u01c4", "D\u017d"]]);
// stroke letters secondary, primary-sub letters after base+a
t("stroke", [["\u00f8", "\u00f3"], ["\u00f8", "oa"],
  ["\u0111", "da"], ["\u0142", "la"], ["\u017f", "sa"],
  ["\u00f0", "da"], ["\u0127", "ha"], ["\u0192", "fa"],
  ["\u014b", "na"], ["\u0167", "ta"], ["\u0259", "ea"],
  ["\u025b", "e"], ["\u0254", "o"], ["\u026a", "i"],
  ["\u028a", "u"], ["\u028c", "v"]]);
// Greek: case tertiary, final sigma secondary
t("greek", [["\u03b1", "\u0391"], ["\u03c3", "\u03c2"],
  ["\u03c2", "\u03a3"], ["\u03c2", "\u03c3\u0301"],
  ["\u03ac", "\u03b1"], ["\u0390", "\u03ca"],
  ["\u03bc", "\u00b5"], ["\u00b5", "\u039c"]]);
console.log("greek sort",
  [..."\u03c9\u03c8\u03c7\u03c6\u03c5\u03c4\u03c3\u03c2\u03c1\u03c0\u03bf\u03be\u03bd\u03bc\u03bb\u03ba\u03b9\u03b8\u03b7\u03b6\u03b5\u03b4\u03b3\u03b2\u03b1"]
  .sort((x, y) => x.localeCompare(y)).join(""));
// Cyrillic: case, yo secondary, extra letters primary-sub
t("cyr", [["\u0430", "\u0410"], ["\u0451", "\u0435"],
  ["\u0451", "\u0436"], ["\u0454", "\u0435\u0430"],
  ["\u0456", "\u0438\u0430"], ["\u0457", "\u0439"],
  ["\u0458", "\u0439"], ["\u0459", "\u043b"],
  ["\u045f", "\u0447"], ["\u0491", "\u0433"],
  ["\u0491", "\u0434"], ["\u04d9", "\u0430\u0430"],
  ["\u04e9", "\u043e"], ["\u04bb", "\u0445"]]);
console.log("cyr sort",
  [..."\u044f\u044e\u044d\u044c\u044b\u044a\u0449\u0448\u0447\u0446\u0445\u0444\u0443\u0442\u0441\u0440\u043f\u043e\u043d\u043c\u043b\u043a\u0439\u0438\u0437\u0436\u0451\u0435\u0434\u0433\u0432\u0431\u0430"]
  .sort((x, y) => x.localeCompare(y)).join(""));
// Hebrew finals, Arabic hamza forms
t("heb arab", [["\u05da", "\u05db"], ["\u05da", "\u05dc"],
  ["\u05dd", "\u05de"], ["\u0622", "\u0627"],
  ["\u0623", "\u0627"], ["\u0625", "\u0627"],
  ["\u0629", "\u0647"], ["\u0649", "\u064a"],
  ["\u0627", "\u0628"]]);
// Armenian / Georgian / Cherokee case
t("case scripts", [["\u0561", "\u0531"], ["\u10d0", "\u1c90"],
  ["\uab70", "\u13a0"], ["\uab70", "\uab71"]]);
// kana: hiragana/katakana share primary, small before full
t("kana", [["\u3042", "\u30a2"], ["\u30a2", "\u3044"],
  ["\u30a1", "\u3042"], ["\u3041", "\u3042"],
  ["\u30f2", "\u3092"], ["\u30f3", "\u3093"],
  ["\uff71", "\u30a2"], ["\u30fc", "\u3042"]]);
// script order
t("scripts", [["a", "\u03b1"], ["\u03b1", "\u0430"],
  ["\u0430", "\u10d0"], ["\u10d0", "\u0561"],
  ["\u0561", "\u05d0"], ["\u05d0", "\u0627"],
  ["\u0627", "\u4e2d"], ["\uac00", "\u3042"],
  ["\u3042", "\u4e2d"], ["\u4e2d", "\u6587"]]);
// punctuation < digits < letters; other digits = value
t("punct digit", [["_".localeCompare ? "_" : "_", "1"],
  ["-", "1"], [" ", "_"], ["\u00a0", "_"], ["1", "a"],
  ["\u0661", "1"], ["\u0967", "1"], ["\uff11", "1"],
  ["2", "10"], ["a2", "a10"], ["\u00bd", "1/2"],
  ["\u2161", "ii"], ["\u00b2", "2"], ["\u2460", "1"]]);
console.log("punct sort",
  ["$", "~", "|", ">", "=", "<", "+", "^", "`", "%", "#",
   "&", "\\", "/", "*", "@", "}", "{", "]", "[", ")", "(",
   "\"", "'", ".", "?", "!", ":", ";", ",", "-", "_", " "]
  .sort((x, y) => x.localeCompare(y))
  .map((c) => JSON.stringify(c)).join(" "));
// form variants tertiary/secondary
t("forms", [["\uff21", "A"], ["\uff41", "a"],
  ["\uff41", "A"], ["\u24b6", "A"], ["\u24d0", "a"],
  ["\u1d00", "a"], ["\u02b0", "h"], ["\u00aa", "A"],
  ["\u212a", "K"], ["\u212a", "k"]]);
// basics
t("basic", [["", "a"], ["a", ""], ["", ""], ["a", "A"],
  ["ab", "\u00e1c"], ["\u00e1b", "ab"], ["\u00e1b", "ac"],
  ["apple", "Apple"], ["apple", "apply"]]);
console.log("done");
