// URL host parsing (WHATWG): special schemes get
// domain-to-ASCII (punycode IDNA labels, fullwidth and
// ideographic-dot mapping, Unicode lowercase, NFC), IPv4
// in short/octal/hex forms with ends-in-a-number failure,
// and canonical IPv6. Non-special // hosts are opaque
// (percent-encoded, %XX kept). Forbidden host code points
// fail; host/hostname setters validate and no-op on bad
// input, keeping the old port when the new one is absent,
// empty or invalid. UTS46 is approximate: no bidi/joiner
// context checks.
function t(label, fn) {
  try { console.log(label, JSON.stringify(fn())); }
  catch (e) { console.log(label, e.name + ": " + e.message); }
}
for (const h of ["é.com", "bücher.de", "münchen.de", "日本.jp",
                 "💩.la", "faß.de", "☃-⌘.com", "Ελληνικά.gr",
                 "MÜNCHEN.DE", "ｅｘａｍｐｌｅ.com", "a。b.com",
                 "xn--bcher-kva.de", "EXAMPLE.COM", "%41.com"])
  t("idna " + h, () => new URL("https://" + h + "/").hostname);
for (const h of ["a b.com", "a%20b.com", "a%2fb.com", "a%.com",
                 "a%ff.com"])
  t("bad host " + h, () => new URL("https://" + h + "/").hostname);
for (const h of ["127.0.0.1", "127.1", "127.0.1", "2130706433",
                 "0x7f000001", "0x7f.1", "0177.0.0.1",
                 "030070000001", "1.2.3", "4294967295", "0",
                 "1.2.3.04", "0x", "1.2.3.4."])
  t("ipv4 " + h, () => new URL("https://" + h + "/").hostname);
for (const h of ["1.2.3.4.5", "256.1.1.1", "127.0.0.256",
                 "9999999999", "4294967296", "1..2",
                 "08.0.0.1", "a.1", "1a.2.3.4"])
  t("bad ipv4 " + h, () => new URL("https://" + h + "/").hostname);
for (const h of ["[::1]", "[::]", "[2001:db8::1]",
                 "[::ffff:127.0.0.1]", "[1:0:0:2:0:0:0:3]",
                 "[0:0:0:0:0:0:0:1]"])
  t("ipv6 " + h, () => new URL("https://" + h + "/").hostname);
for (const h of ["[fe80::1%25eth0]", "[1:2:3:4:5:6:7:8:9]",
                 "[::ffff:999.1.1.1]", "[gggg::1]", "[:]",
                 "[1::2::3]", "[12345::]"])
  t("bad ipv6 " + h, () => new URL("https://" + h + "/").hostname);
t("slashes", () =>
  ["https:///a.com/p", "https:/a.com/p", "https:a.com/p",
   "file:/a", "file:a", "file://c:/a", "file://localhost/a"]
    .map((s) => new URL(s).href).join(" "));
t("same-scheme base", () =>
  new URL("http:path", "http://a.com/dir/x").href + " " +
  new URL("http:/path", "http://a.com/dir/x").href);
t("opaque host", () =>
  new URL("custom://%41.com/a").href + " " +
  new URL("custom://é.com/a").href);
t("opaque bad host", () => new URL("custom://a b/a").href);
t("set hostname idna", () => {
  const u = new URL("https://a.com/");
  u.hostname = "münchen.de";
  return u.href;
});
t("set hostname ipv4", () => {
  const u = new URL("https://a.com/");
  u.hostname = "127.1";
  return u.href;
});
t("set hostname bad", () => {
  const u = new URL("https://a.com/");
  u.hostname = "a b.com";
  u.hostname = "";
  u.hostname = "b.com:8443";
  return u.href;
});
t("set hostname v6", () => {
  const u = new URL("https://a.com/");
  u.hostname = "[::1]";
  return u.href;
});
t("set host", () => {
  const u = new URL("https://a.com:8443/");
  u.host = "münchen.de";
  const a = u.href;
  u.host = "b.com:99999";
  const b = u.href;
  u.host = "c.com:9443";
  return a + " " + b + " " + u.href;
});
t("ws ipv4", () => new URL("ws://127.1:80/chat").href);
t("file idna", () => new URL("file://münchen.de/a").href);
