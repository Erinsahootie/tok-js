// Round 149 (WPT urlpattern): search/hash group capture,
// component normalization, invalid-pattern validation with
// ERR_INVALID_URL_PATTERN.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.code || "", e.message); }
}
t("search groups", () => {
  const pattern = new URLPattern({ search: "?q=:term" });
  const result = pattern.exec("https://x/?q=hi");
  return [pattern.search, pattern.test("https://x/?q=hi"),
    result.search.groups, result.search.input];
});
t("hash groups", () => {
  const pattern = new URLPattern({ search: "q=:term", hash: "#s=:id" });
  const result = pattern.exec("https://x/?q=hi#s=2");
  return [pattern.hash, result.hash.groups, result.search.groups,
    result.pathname.groups, result.hostname.input];
});
t("components", () => {
  const pattern = new URLPattern(
    "https://*.example.com/:id");
  const result = pattern.exec("https://a.example.com/42");
  return [pattern.protocol, pattern.hostname, pattern.pathname,
    result.hostname.groups, result.pathname.groups];
});
t("empty pathname", () => new URLPattern({ pathname: "" }).pathname);
t("invalid regex group", () => new URLPattern({ pathname: "/:id(" }));
t("duplicate group", () =>
  new URLPattern({ pathname: "/:id/:id" }));
t("empty group name", () => new URLPattern({ pathname: "/:" }));
t("unbalanced brace", () => new URLPattern({ pathname: "/{id" }));
t("protocol modifier", () => new URLPattern({ protocol: "https?" }));
t("wildcard", () => {
  const pattern = new URLPattern({ pathname: "/files/*" });
  const result = pattern.exec("https://x/files/a/b.txt");
  return [pattern.test("https://x/files/a/b.txt"),
    result.pathname.groups];
});
