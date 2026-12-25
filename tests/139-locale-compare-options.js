// Round 139 (Test262 built-ins/String/prototype/
// localeCompare + Intl.Collator options shape, no Intl):
// numeric, sensitivity, caseFirst and ignorePunctuation
// options are honoured sign-only; invalid option values
// throw RangeError like Node.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
const sign = n => Math.sign(n);
t("numeric", () => sign("a2".localeCompare("a10", undefined,
                                           { numeric: true })));
t("numeric off", () => sign("a2".localeCompare("a10")));
t("numeric leading zeros", () =>
  sign("a02".localeCompare("a2", undefined, { numeric: true })));
t("numeric multiple runs", () =>
  sign("x1y10".localeCompare("x1y2", undefined,
                              { numeric: true })));
t("numeric big", () =>
  sign("a99999999999999999999".localeCompare(
    "a100000000000000000000", undefined, { numeric: true })));
t("sensitivity base accent", () =>
  sign("é".localeCompare("e", undefined,
                          { sensitivity: "base" })));
t("sensitivity base case", () =>
  sign("a".localeCompare("A", undefined,
                          { sensitivity: "base" })));
t("sensitivity accent case", () =>
  sign("a".localeCompare("A", undefined,
                          { sensitivity: "accent" })));
t("sensitivity accent accent", () =>
  sign("é".localeCompare("e", undefined,
                          { sensitivity: "accent" })));
t("sensitivity case accent", () =>
  sign("é".localeCompare("e", undefined,
                          { sensitivity: "case" })));
t("sensitivity case case", () =>
  sign("a".localeCompare("A", undefined,
                          { sensitivity: "case" })));
t("sensitivity variant", () =>
  sign("é".localeCompare("e", undefined,
                          { sensitivity: "variant" })));
t("caseFirst upper", () =>
  sign("a".localeCompare("A", undefined,
                          { caseFirst: "upper" })));
t("caseFirst lower", () =>
  sign("a".localeCompare("A", undefined,
                          { caseFirst: "lower" })));
t("caseFirst false", () =>
  sign("a".localeCompare("A", undefined,
                          { caseFirst: "false" })));
t("ignorePunctuation", () =>
  sign("a-b".localeCompare("ab", undefined,
                            { ignorePunctuation: true })));
t("ignorePunctuation space", () =>
  sign("a b".localeCompare("ab", undefined,
                            { ignorePunctuation: true })));
t("punctuation default", () =>
  sign("a-b".localeCompare("ab")));
t("invalid sensitivity", () =>
  "a".localeCompare("b", undefined, { sensitivity: "bogus" }));
t("invalid caseFirst", () =>
  "a".localeCompare("b", undefined, { caseFirst: "bogus" }));
t("invalid usage", () =>
  "a".localeCompare("b", undefined, { usage: "bogus" }));
t("options null", () => sign("a".localeCompare("b", undefined, null)));
t("locale string ignored shape", () =>
  sign("a".localeCompare("b", "en-US")));
t("locale array", () => sign("a".localeCompare("b", ["en-US"])));
t("numeric with sensitivity base", () =>
  sign("é2".localeCompare("e10", undefined,
                           { numeric: true,
                             sensitivity: "base" })));
t("collation option accepted", () =>
  sign("a".localeCompare("b", undefined, { collation: "phonebk" })));
t("equal strings options", () =>
  "abc".localeCompare("abc", undefined, { numeric: true }));
