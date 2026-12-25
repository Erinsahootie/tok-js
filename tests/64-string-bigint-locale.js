// String toLocaleUpperCase/toLocaleLowerCase (incl. Turkic,
// final sigma, dotted I) + BigInt toLocaleString grouping.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
t("locale lower", () => "ABC".toLocaleLowerCase("en-US"));
t("locale upper", () => "abc".toLocaleUpperCase("en-US"));
t("tr lower I", () => "I".toLocaleLowerCase("tr"));
t("tr lower dotted", () => "İ".toLocaleLowerCase("tr"));
t("tr upper i", () => "i".toLocaleUpperCase("tr"));
t("tr upper dotless", () => "ı".toLocaleUpperCase("tr-TR"));
t("default dotted lower", () => "İ".toLowerCase());
t("final sigma", () => "ΣΣ".toLowerCase());
t("sigma medial", () => "ΣΑΣ".toLowerCase());
t("sharp s", () => "ß".toLocaleUpperCase("de"));
t("lengths", () => [String.prototype.toLocaleLowerCase.length, String.prototype.toLocaleUpperCase.length]);
t("bigint locale", () => (1234567n).toLocaleString("en-US"));
t("bigint locale big", () => (12345678901234567890n).toLocaleString("en-US"));
t("bigint locale neg", () => (-1234n).toLocaleString("en-US"));
t("bigint locale small", () => (42n).toLocaleString("en-US"));
t("bigint desc", () => { let d = Object.getOwnPropertyDescriptor(BigInt.prototype, "toLocaleString"); return [typeof d.value, d.enumerable, d.configurable]; });
console.log("done");
