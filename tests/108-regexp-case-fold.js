// Round 108: RegExp ignoreCase Canonicalize (Test262
// RegExp/ignoreCase + WPT): Unicode simple case folding under
// u/v (Kelvin sign, long s, Angstrom, final sigma, micro
// sign, sharp s), the non-Unicode uppercase rule without u
// (Kelvin/long-s/sharp-s do NOT fold), classes/ranges/negated
// classes, backreferences, \w/\b under iu, quantifiers,
// replace/match, modifier groups, code-point dot under u.
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
t("kelvin iu", () => /\u212A/iu.test("k") && /k/iu.test("\u212A") &&
  /K/iu.test("\u212A"));
t("kelvin i only", () => /\u212A/i.test("k") || /k/i.test("\u212A"));
t("long s iu", () => /\u017F/iu.test("s") && /s/iu.test("\u017F"));
t("long s i only", () => /\u017F/i.test("s"));
t("angstrom iu", () => /\u212B/iu.test("\u00E5") &&
  /\u00C5/iu.test("\u212B") && /\u00E5/iu.test("\u212B"));
t("angstrom i only", () => /\u212B/i.test("\u00E5"));
t("sigma iu", () => /\u03C3/iu.test("\u03C2") &&
  /\u03C2/iu.test("\u03A3"));
t("sigma i", () => /\u03C3/i.test("\u03C2"));
t("micro iu", () => /\u00B5/iu.test("\u03BC") &&
  /\u03BC/iu.test("\u039C"));
t("micro i", () => /\u00B5/i.test("\u03BC"));
t("sharp iu", () => /\u00DF/iu.test("\u1E9E"));
t("sharp i", () => /\u00DF/i.test("\u1E9E"));
t("e-acute i", () => /\u00E9/i.test("\u00C9") &&
  /\u00C9/i.test("\u00E9"));
t("greek i", () => /\u03B1/i.test("\u0391"));
t("cyrillic i", () => /\u0430/i.test("\u0410"));
t("dotless", () => /i/iu.test("\u0131") || /\u0130/iu.test("i") ||
  /\u0131/i.test("I"));
t("ligature no fold", () => /\uFB03/iu.test("ffi"));
t("deseret iu", () => /\u{10428}/iu.test("\u{10400}"));
t("deseret i", () => /\u{10428}/i.test("\u{10400}"));
t("cherokee iu", () => /\u13A0/iu.test("\uAB70"));
t("greek symbol iu", () => /\u03D0/iu.test("\u03B2"));
t("cyrillic tall iu", () => /\u1C80/iu.test("\u0412"));
t("class kelvin", () => /[\u212A]/iu.test("k") &&
  /[k]/iu.test("\u212A") && /[a-z]/iu.test("\u212A") &&
  /[A-Z]/iu.test("\u212A") && /[a-z]/iu.test("\u017F"));
t("class neg kelvin", () => /[^\u212A]/iu.test("k") ||
  /[^k]/iu.test("\u212A"));
t("class e-acute", () => /[\u00E9]/i.test("\u00C9") &&
  /[\u00E0-\u00FF]/i.test("\u00C9"));
t("class range i no kelvin", () => /[a-z]/i.test("\u212A") ||
  /[s]/i.test("\u017F"));
t("v class", () => /[\u212A]/iv.test("k") &&
  /[a-z]/iv.test("\u212A") && !/[^\u212A]/iv.test("k"));
t("backref iu", () => /(k)\1/iu.test("k\u212A") &&
  /(\u212A)\1/iu.test("\u212Ak"));
t("backref i", () => /(\u00E9)\1/i.test("\u00E9\u00C9"));
t("quantifier iu", () => /k+/iu.exec("x\u212A\u212Ak")[0].length === 3);
t("quantifier i", () => /\u00E9+/i.exec("\u00C9\u00C9\u00E9")[0]);
t("replace iu", () => "K\u212Ak".replace(/k/giu, "x"));
t("match iu", () => "s\u017FS".match(/s/giu));
t("search iu", () => "ab\u212A".search(/k/iu));
t("word iu", () => /\w/iu.test("\u212A") && /[\w]/iu.test("\u017F") &&
  !/\W/iu.test("\u212A"));
t("word i only", () => /\w/i.test("\u212A"));
t("boundary iu", () => /\bk/iu.test("\u212A") && /k\b/iu.test("\u212A"));
t("modifier i", () => /(?i:\u00E9)/u.test("\u00C9") &&
  /(?i:k)/u.test("K") && !/(?-i:k)/iu.test("\u212A"));
t("escape x", () => /\xE9/i.test("\u00C9") && /\x6B/iu.test("\u212A"));
t("escape u class", () => /[\u00E9]/i.test("\u00C9"));
t("dot u astral", () => /^.$/u.test("\u{1F600}") &&
  !/^..$/u.test("\u{1F600}"));
t("dot line sep", () => !/./.test("\u2028") && /./s.test("\u2028"));
t("class astral u", () => /[\u{1F600}]/u.exec("\u{1F600}")[0].length);
t("neg class u", () => /[^a]/u.exec("\u{1F600}")[0].length);
t("split iu", () => "a\u212AbKc".split(/k/iu));
t("exec index iu", () => /k/iu.exec("ab\u212A").index);
console.log("done");
