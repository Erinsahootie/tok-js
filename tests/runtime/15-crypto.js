// Web Crypto: digest known answers + random shapes
function hex(buffer) {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function main() {
  const data = new TextEncoder().encode("abc");
  console.log(hex(await crypto.subtle.digest("SHA-1", data)));
  console.log(hex(await crypto.subtle.digest("SHA-256", data)));
  console.log(hex(await crypto.subtle.digest("SHA-384", data)));
  console.log(hex(await crypto.subtle.digest("SHA-512", data)));
  console.log(hex(await crypto.subtle.digest({ name: "SHA-256" },
    new Uint8Array(0))));
  try {
    await crypto.subtle.digest("MD5", data);
    console.log("no-throw");
  } catch (e) { console.log("digest-err", e.name); }
  const random = new Uint8Array(16);
  const returned = crypto.getRandomValues(random);
  console.log(returned === random, random.length);
  const ints = crypto.getRandomValues(new Int32Array(4));
  console.log(ints.length, ints instanceof Int32Array);
  try {
    crypto.getRandomValues(new Float64Array(2));
    console.log("no-throw");
  } catch (e) { console.log("float-err", e.name); }
  const uuid = crypto.randomUUID();
  console.log(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    .test(uuid), uuid.length);
  console.log(crypto instanceof Crypto, crypto.subtle instanceof SubtleCrypto,
    typeof CryptoKey);
}
main();
