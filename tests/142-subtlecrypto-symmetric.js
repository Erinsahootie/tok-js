// Round 142 (WPT WebCryptoAPI): SubtleCrypto symmetric
// operations -- HMAC, AES-GCM/CBC/CTR/KW, PBKDF2, HKDF
// generate/import/export/sign/verify/encrypt/decrypt/
// deriveBits/deriveKey/wrapKey/unwrapKey.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
async function ta(label, f) {
  try { console.log(label, JSON.stringify(await f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
const subtle = crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (buf) => Array.from(new Uint8Array(buf),
  (b) => b.toString(16).padStart(2, "0")).join("");
(async () => {
  await ta("hmac generate", async () => {
    const k = await subtle.generateKey(
      { name: "HMAC", hash: "SHA-256" }, true, ["sign", "verify"]);
    return [k.type, k.extractable, k.algorithm, k.usages,
      (await subtle.exportKey("raw", k)).byteLength];
  });
  await ta("hmac sign verify", async () => {
    const k = await subtle.importKey("raw", new Uint8Array(32),
      { name: "HMAC", hash: "SHA-256" }, true, ["sign", "verify"]);
    const sig = await subtle.sign("HMAC", k, enc.encode("hello"));
    return [hex(sig),
      await subtle.verify("HMAC", k, sig, enc.encode("hello")),
      await subtle.verify("HMAC", k, sig, enc.encode("bye"))];
  });
  await ta("aes-gcm", async () => {
    const k = await subtle.importKey("raw", new Uint8Array(32),
      { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
    const ct = await subtle.encrypt(
      { name: "AES-GCM", iv: new Uint8Array(12) }, k,
      enc.encode("hello"));
    const pt = await subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(12) }, k, ct);
    return [k.algorithm, Array.from(new Uint8Array(ct)), dec.decode(pt)];
  });
  await ta("aes-cbc ctr", async () => {
    const kc = await subtle.importKey("raw", new Uint8Array(16),
      { name: "AES-CBC" }, true, ["encrypt", "decrypt"]);
    const ct = await subtle.encrypt(
      { name: "AES-CBC", iv: new Uint8Array(16) }, kc,
      enc.encode("hello world hello!"));
    const pt = await subtle.decrypt(
      { name: "AES-CBC", iv: new Uint8Array(16) }, kc, ct);
    const kt = await subtle.importKey("raw", new Uint8Array(16),
      { name: "AES-CTR" }, true, ["encrypt", "decrypt"]);
    const ct2 = await subtle.encrypt(
      { name: "AES-CTR", counter: new Uint8Array(16), length: 64 },
      kt, enc.encode("hello"));
    const pt2 = await subtle.decrypt(
      { name: "AES-CTR", counter: new Uint8Array(16), length: 64 },
      kt, ct2);
    return [hex(ct), dec.decode(pt), hex(ct2), dec.decode(pt2)];
  });
  await ta("pbkdf2 hkdf", async () => {
    const base = await subtle.importKey("raw", enc.encode("pw"),
      "PBKDF2", false, ["deriveBits", "deriveKey"]);
    const bits = await subtle.deriveBits(
      { name: "PBKDF2", salt: enc.encode("salt"), iterations: 1000,
        hash: "SHA-256" }, base, 256);
    const hk = await subtle.importKey("raw", enc.encode("ikm"),
      "HKDF", false, ["deriveBits"]);
    const bits2 = await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0),
        info: new Uint8Array(0) }, hk, 256);
    const derived = await subtle.deriveKey(
      { name: "PBKDF2", salt: new Uint8Array([1]), iterations: 10,
        hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 128 }, true, ["encrypt"]);
    return [hex(bits), hex(bits2), derived.algorithm,
      hex(await subtle.exportKey("raw", derived))];
  });
  await ta("jwk wrap unwrap", async () => {
    const k = await subtle.importKey("raw", new Uint8Array(16),
      { name: "AES-GCM" }, true, ["encrypt"]);
    const jwk = await subtle.exportKey("jwk", k);
    const back = await subtle.importKey("jwk", jwk,
      { name: "AES-GCM" }, true, ["encrypt"]);
    const wrapKey = await subtle.importKey("raw", new Uint8Array(16),
      { name: "AES-KW" }, true, ["wrapKey", "unwrapKey"]);
    const wrapped = await subtle.wrapKey("raw", k, wrapKey, "AES-KW");
    const unwrapped = await subtle.unwrapKey("raw", wrapped, wrapKey,
      "AES-KW", { name: "AES-GCM" }, true, ["encrypt"]);
    return [jwk, back.algorithm, wrapped.byteLength,
      unwrapped.algorithm];
  });
  await ta("errors", async () => {
    const out = [];
    const attempts = [
      () => subtle.generateKey({ name: "AES-GCM", length: 128 },
        true, ["sign"]),
      () => subtle.generateKey({ name: "AES-GCM", length: 128 },
        true, []),
      () => subtle.generateKey({ name: "NOPE" }, true, ["encrypt"]),
      async () => {
        const k = await subtle.generateKey(
          { name: "AES-GCM", length: 128 }, false, ["encrypt"]);
        return subtle.exportKey("raw", k);
      }
    ];
    for (const attempt of attempts) {
      try { await attempt(); out.push("ok"); }
      catch (e) { out.push(e.name + ": " + e.message); }
    }
    return out;
  });
})();
