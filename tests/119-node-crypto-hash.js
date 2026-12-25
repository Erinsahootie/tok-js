// Round 119: node:crypto hashes/HMAC/PBKDF2/HKDF (was stubs).
// Differential vs Node; random family shape only.
const c = require("crypto");
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.code, e.message); }
}
for (const a of ["md5","sha1","sha224","sha256","sha384","sha512",
                 "sha512-224","sha512-256","SHA256","sha-256"])
  t(a, () => c.createHash(a).update("abc").digest("hex"));
t("empty sha256", () => c.createHash("sha256").digest("hex"));
t("long md5", () => c.createHash("md5").update("x".repeat(1000)).digest("hex"));
t("long sha512", () => c.createHash("sha512").update("y".repeat(500)).digest("hex"));
t("multi update", () => c.createHash("sha256").update("a")
  .update(Buffer.from("b")).update(new Uint8Array([99]))
  .update(new DataView(new Uint8Array([100]).buffer)).digest("base64"));
t("enc hex in", () => c.createHash("sha256").update("616263", "hex").digest("hex"));
t("enc latin1 in", () => c.createHash("sha256").update("é", "latin1").digest("hex"));
t("digest buf", () => [...c.createHash("md5").update("abc").digest()]);
t("digest base64url", () => c.createHash("sha256").update("abc").digest("base64url"));
t("digest latin1 len", () => c.createHash("sha256").update("abc").digest("latin1").length);
t("copy", () => { const h = c.createHash("sha256").update("a");
  const g = h.copy(); h.update("b"); g.update("c");
  return [h.digest("hex"), g.digest("hex")]; });
t("update after digest", () => { const h = c.createHash("sha256");
  h.digest(); return h.update("x"); });
t("digest twice", () => { const h = c.createHash("sha256");
  h.digest(); return h.digest(); });
t("bad alg", () => c.createHash("nope"));
t("alg num", () => c.createHash(5));
t("update num", () => c.createHash("sha256").update(5));
const streamOut = [];
{ const h = c.createHash("sha256");
  h.on("data", d => streamOut.push(d.toString("hex")));
  h.write("ab"); h.end("c"); }
t("hash is transform", () =>
  c.createHash("sha256") instanceof require("stream").Transform);
t("hmac", () => c.createHmac("sha256", "key").update("abc").digest("hex"));
t("hmac long key", () => c.createHmac("sha256", "k".repeat(100)).update("abc").digest("hex"));
t("hmac empty key", () => c.createHmac("md5", "").update("abc").digest("hex"));
t("hmac buf key no copy", () => { const h = c.createHmac("sha1", Buffer.from("k"));
  return [typeof h.copy, h.update("abc").digest("hex")]; });
t("hmac bad alg", () => c.createHmac("nope", "k"));
t("pbkdf2Sync", () => c.pbkdf2Sync("password", "salt", 1000, 32, "sha256").toString("hex"));
t("pbkdf2Sync md5 long", () => c.pbkdf2Sync("password", "salt", 2, 40, "md5").toString("hex"));
t("pbkdf2Sync buf", () => c.pbkdf2Sync(Buffer.from("p"), Buffer.from("s"), 1, 16, "sha1").toString("hex"));
t("pbkdf2 bad iter", () => c.pbkdf2Sync("p", "s", 0, 32, "sha256"));
t("pbkdf2 bad digest", () => c.pbkdf2Sync("p", "s", 1, 32, "nope"));
t("hkdfSync", () => Buffer.from(c.hkdfSync("sha256", "key", "salt", "info", 32)).toString("hex"));
t("hkdfSync empty salt info", () => Buffer.from(c.hkdfSync("sha512", "key", "", "", 42)).toString("hex"));
t("hkdf bad digest", () => c.hkdfSync("nope", "k", "s", "i", 32));
t("getHashes has", () => ["md5","sha1","sha224","sha256","sha384",
  "sha512","sha512-224","sha512-256"].map(a => c.getHashes().includes(a)));
t("timingSafeEqual", () => [c.timingSafeEqual(Buffer.from("ab"), Buffer.from("ab")),
  c.timingSafeEqual(Buffer.from("ab"), Buffer.from("ac"))]);
t("random shape", () => [c.randomBytes(8).length,
  /^[0-9a-f-]{36}$/.test(c.randomUUID())]);
// async forms settle after the sync lines, in call order
c.pbkdf2("password", "salt", 10, 16, "sha256", (e, k) =>
  console.log("pbkdf2 async", e, k.toString("hex")));
c.hkdf("sha256", "key", "salt", "info", 16, (e, k) =>
  console.log("hkdf async", e, Buffer.from(k).toString("hex")));
setTimeout(() => console.log("hash stream", JSON.stringify(streamOut)), 20);
