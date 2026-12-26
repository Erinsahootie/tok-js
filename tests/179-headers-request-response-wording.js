// Round 179 (Node/undici wording): Headers method errors,
// Request/Response constructor errors, body-used errors.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("set name", () => new Headers().set("bad name", "v"));
t("append name", () => new Headers().append("bad name", "v"));
t("ctor name", () => new Headers([["bad name", "v"]]));
t("get name", () => new Headers().get("bad name"));
t("set value", () => new Headers().set("x", "a\nb"));
t("append value", () => new Headers().append("x", "a\nb"));
t("req get body", () =>
  new Request("https://ex.com", { method: "GET", body: "x" }));
t("resp 204", () => new Response("x", { status: 204 }));
t("resp 999", () => new Response(null, { status: 999 }));
(async () => {
  const r = new Response("hi");
  await r.text();
  try { await r.text(); } catch (e) {
    console.log("body again", e.name, e.message);
  }
  const q = new Request("https://ex.com",
    { method: "POST", body: "hi" });
  await q.text();
  try { new Request(q); } catch (e) {
    console.log("req used", e.name, e.message);
  }
})();
