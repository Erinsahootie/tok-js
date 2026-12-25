// Round 155 (Node crypto): createCipheriv/createDecipheriv
// AES-GCM/CBC/CTR sharing the SubtleCrypto AES core,
// generateKeySync KeyObjects, scrypt/scryptSync.
const crypto = require("crypto");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.code || "", e.message); }
}
t("aes-256-gcm", () => {
  const key = Buffer.alloc(32), iv = Buffer.alloc(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat(
    [cipher.update("hello", "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat(
    [decipher.update(encrypted), decipher.final()]);
  return [encrypted.toString("hex"), tag.toString("hex"),
    decrypted.toString()];
});
t("aes-128-cbc ctr", () => {
  const key = Buffer.alloc(16), iv = Buffer.alloc(16);
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  const encrypted = Buffer.concat(
    [cipher.update("hello world hello!", "utf8"), cipher.final()]);
  const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
  const decrypted = Buffer.concat(
    [decipher.update(encrypted), decipher.final()]);
  const ctr = crypto.createCipheriv("aes-128-ctr", key, iv);
  const ctrEncrypted = Buffer.concat(
    [ctr.update("hello", "utf8"), ctr.final()]);
  const ctrDecipher = crypto.createDecipheriv("aes-128-ctr", key, iv);
  const ctrDecrypted = Buffer.concat(
    [ctrDecipher.update(ctrEncrypted), ctrDecipher.final()]);
  return [encrypted.toString("hex"), decrypted.toString(),
    ctrEncrypted.toString("hex"), ctrDecrypted.toString()];
});
t("gcm aad", () => {
  const key = Buffer.alloc(16), iv = Buffer.alloc(12);
  const cipher = crypto.createCipheriv("aes-128-gcm", key, iv);
  cipher.setAAD(Buffer.from("aad"));
  const encrypted = Buffer.concat(
    [cipher.update("secret", "utf8"), cipher.final()]);
  const decipher = crypto.createDecipheriv("aes-128-gcm", key, iv);
  decipher.setAAD(Buffer.from("aad"));
  decipher.setAuthTag(cipher.getAuthTag());
  return Buffer.concat(
    [decipher.update(encrypted), decipher.final()]).toString();
});
t("scrypt", () => crypto.scryptSync("pw", "salt", 32,
  { N: 1024, r: 8, p: 1 }).toString("hex"));
t("generateKeySync", () => {
  const hmac = crypto.generateKeySync("hmac", { length: 256 });
  const aes = crypto.generateKeySync("aes", { length: 128 });
  return [hmac.type, hmac.symmetricKeySize, hmac.export().length,
    aes.type, aes.symmetricKeySize, aes.export().length];
});
t("getCiphers", () => {
  const ciphers = crypto.getCiphers();
  return [ciphers.includes("aes-256-gcm"),
    ciphers.includes("aes-128-cbc")];
});
(async () => {
  const derived = await new Promise((resolve, reject) => {
    crypto.scrypt("pw", "salt", 32, { N: 1024, r: 8, p: 1 },
      (error, key) => error ? reject(error) : resolve(key));
  });
  console.log("scrypt async", JSON.stringify(derived.toString("hex")));
})();
