// Round 112: RegExp \s / \S Unicode whitespace (Test262
// RegExp character-class escapes + WPT): \s is WhiteSpace +
// LineTerminator (NBSP, U+1680, U+2000-200A, U+2028/2029,
// U+202F, U+205F, U+3000, BOM U+FEFF), not just ASCII.
// U+0085 NEL and U+180E are not \s. \p{White_Space} differs
// from \s exactly at U+0085 (in) and U+FEFF (out).
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
const ws = [0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20, 0xa0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006,
  0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f,
  0x205f, 0x3000, 0xfeff];
for (const cp of ws) {
  const s = String.fromCodePoint(cp);
  console.log(cp.toString(16), /\s/.test(s), /\S/.test(s),
    /[\s]/.test(s), /[^\s]/.test(s), /[\S]/.test(s),
    /[^\S]/.test(s), /\s/u.test(s), /[\s]/v.test(s),
    /\p{White_Space}/u.test(s),
    ("a" + s + "b").split(/\s/).length,
    ("a" + s + "b").replace(/\s/g, "_").length);
}
for (const cp of [0x85, 0x180e, 0x200b, 0x2060, 0x00ad, 0x061c]) {
  const s = String.fromCodePoint(cp);
  console.log("not", cp.toString(16), /\s/.test(s), /\S/.test(s),
    /[\s]/v.test(s), /\p{White_Space}/u.test(s),
    /\P{White_Space}/u.test(s));
}
t("quantifier", () => /\s+/.exec(" \u00a0\u2003\u3000x")[0].length);
t("quantifier lazy", () =>
  /^\s+?x/.exec("\u00a0\u2003x")[0].length);
t("trim pattern", () =>
  "\u00a0\ufeff x \u2028\u3000".replace(/^\s+|\s+$/g, ""));
t("split words", () =>
  "a\u00a0b\u2003c\u3000d".split(/\s+/));
t("class union", () => /[\s,]/.test("\u2003") &&
  /[\d\s]/.test("\u00a0") && /[\w\s]/.test("\u3000"));
t("class neg union", () => /[^\s,]/.test("\u00a0") ||
  /[^\d\s]/.test("\u2003"));
t("v intersect", () => /[\s&&\S]/v.test("\u00a0"));
t("v difference", () => /[\s--\u00a0]/v.test("\u00a0") ||
  !/[\s--\u00a0]/v.test("\u2003"));
t("v negated set", () => /[\S]/v.test("\u0085") &&
  !/[\S]/v.test("\u00a0"));
t("anchor multiline ls", () => /^b/m.test("a\u2028b") &&
  /^b/m.test("a\u2029b"));
t("dot ls", () => /./.test("\u2028") || !/./s.test("\u2028"));
t("matchAll", () =>
  [..."a\u00a0b\u2003c".matchAll(/\s/g)].map(m => m.index));
t("search", () => "ab\u3000c".search(/\s/));
t("replace fn", () =>
  "a\u00a0b".replace(/\s/, m => "<" + m.codePointAt(0) + ">"));
t("backref space", () => /(\s)\1/.test("\u00a0\u00a0") &&
  /(\s)\1/.test(" \u00a0"));
t("word boundary", () => /\bx\b/.test("\u00a0x\u2003"));
t("ignoreCase s", () => /[\s]/i.test("\u00a0") &&
  /\s/i.test("\u3000"));
t("exec index", () => /\s/.exec("ab\ufeffc").index);
t("sticky", () => { const r = /\s/y; r.lastIndex = 2;
  return r.exec("ab\u00a0c")[0].codePointAt(0); });
t("global lastIndex", () => { const r = /\s/g;
  r.exec("a\u00a0b\u2003c"); return r.lastIndex; });
t("class union comma", () => /[\w,]/.test(",") &&
  /[\s,]/.test(",") && /[\w\s,]/.test("\u3000") &&
  /[\d\s]/.test("\ufeff"));
t("dot bmp", () => /./.exec("\u00e9x")[0] + /.{2}/.exec("\u00e9\u00e9x")[0]);
t("dot rep backtrack", () => /.+x/.exec("\u00e9\u00e9x")[0]);
t("split no false space", () => "a\u180eb".split(/\s/).length);
console.log("done");
