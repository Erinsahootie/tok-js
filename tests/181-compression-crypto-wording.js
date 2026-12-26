// Round 181 (Node wording): CompressionStream enum error
// and getRandomValues quota error.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("compression", () => new CompressionStream("bad-format"));
t("decompression", () => new DecompressionStream("bad-format"));
t("quota", () => crypto.getRandomValues(new Uint8Array(65537)));
t("ok random", () =>
  crypto.getRandomValues(new Uint8Array(4)).length);
