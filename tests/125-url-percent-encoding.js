// URL percent-encoding (WHATWG encode sets): existing %XX
// triplets and bare % survive verbatim in path, query, hash,
// userinfo and opaque paths -- no decoding (%2F stays a
// segment, not a slash) and no double-encoding (%41 does
// not become %2541). Component sets differ: path keeps
// | [ ], query keeps ` { } | ^, hash keeps { } | ^,
// opaque paths encode only C0/DEL/non-ASCII, and the
// special-scheme query set encodes the apostrophe.
function t(label, fn) {
  try { console.log(label, JSON.stringify(fn())); }
  catch (e) { console.log(label, e.name + ": " + e.message); }
}
t("path pct", () => new URL("https://a.com/%41%2F%3F%23").pathname);
t("path bare pct", () => new URL("https://a.com/%zz/%").pathname);
t("path pct case", () => new URL("https://a.com/%2f%2F%aB").pathname);
t("query pct", () => new URL("https://a.com/?q=%41+%2B").search);
t("hash pct", () => new URL("https://a.com/#%41").hash);
t("userinfo pct", () => new URL("https://%41:%zz@a.com/").href);
t("opaque pct", () => new URL("data:text/plain,hello%20world").href);
t("relative pct", () =>
  new URL("%41?x=%42#%43", "https://a.com/dir/").href);
t("relative query", () => new URL("?q=%41", "https://a.com/p").href);
t("relative hash", () => new URL("#%41", "https://a.com/p").href);
t("dot segments", () =>
  new URL("https://a.com/a/%2e%2e/b").pathname + " " +
  new URL("https://a.com/a/%2E/b").pathname + " " +
  new URL("https://a.com/a/.%2e/b").pathname);
t("path chars", () =>
  new URL("https://a.com/a b<c>d\"e`f{g}h|i^j[k]").pathname);
t("query chars", () =>
  new URL("https://a.com/?q=a b<c>d\"e`f{g}h|i^j[k]").search);
t("hash chars", () =>
  new URL("https://a.com/#a b<c>d\"e`f{g}h|i^j").hash);
t("opaque chars", () => new URL("mailto:a b<c>@d.com").href);
t("opaque unicode", () => new URL("mailto:é@b.com").href);
t("query quote special", () => new URL("https://a.com/?q=a'b").search);
t("query quote file", () => new URL("file:///a?q=a'b").search);
t("query quote nonspecial", () =>
  new URL("custom://a.com/?q=a'b").search);
t("path unicode", () => new URL("https://a.com/é").pathname);
t("set pathname", () => {
  const u = new URL("https://a.com/");
  u.pathname = "/%41/%zz/%";
  return u.href;
});
t("set search", () => {
  const u = new URL("https://a.com/");
  u.search = "?q=%41%zz%";
  return u.href;
});
t("set hash", () => {
  const u = new URL("https://a.com/");
  u.hash = "#%41%zz%";
  return u.href;
});
t("set username", () => {
  const u = new URL("https://a.com/");
  u.username = "%41";
  u.password = "a%b|c";
  return u.href;
});
t("searchParams sync", () => {
  const u = new URL("https://a.com/?q=%41");
  u.searchParams.set("r", "%42");
  return u.href;
});
t("usp roundtrip", () =>
  new URLSearchParams("q=%41").toString() + " " +
  new URLSearchParams("q=%zz").toString());
