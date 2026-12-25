// Round 152 (Node url/punycode): domainToASCII/
// domainToUnicode and the real punycode module.
const url = require("url");
const punycode = require("punycode");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("domainToASCII", () => [
  url.domainToASCII("münchen.de"),
  url.domainToASCII("☃-⌘.com"),
  url.domainToASCII("EXAMPLE.COM"),
  url.domainToASCII(""),
  url.domainToASCII("exa mple.com")
]);
t("domainToUnicode", () => [
  url.domainToUnicode("xn--mnchen-3ya.de"),
  url.domainToUnicode("xn--invalid-"),
  url.domainToUnicode("example.com")
]);
t("punycode", () => [
  punycode.encode("münchen"),
  punycode.decode("mnchen-3ya"),
  punycode.toASCII("münchen.de"),
  punycode.toUnicode("xn--mnchen-3ya.de"),
  punycode.version
]);
t("ucs2", () => [
  punycode.ucs2.decode("a☃"),
  punycode.ucs2.encode([97, 9731])
]);
t("round trip", () => {
  const ascii = url.domainToASCII("bücher.example");
  return [ascii, url.domainToUnicode(ascii)];
});
