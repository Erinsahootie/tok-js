// Bun.hash / CryptoHasher / password (differential vs Bun)
console.log("hash", typeof Bun.hash("hello"),
  Bun.hash("hello").toString(), Bun.hash("").toString(),
  Bun.hash("hello", 42).toString(),
  Bun.hash(new Uint8Array([104, 105])).toString(),
  Bun.hash("x".repeat(100)).toString());
for (const algo of ["md5", "sha1", "sha224", "sha256", "sha384",
                    "sha512", "sha512-256", "blake2b256",
                    "blake2b512"]) {
  const hasher = new Bun.CryptoHasher(algo);
  hasher.update("hel");
  hasher.update("lo");
  const digest = hasher.digest("hex");
  console.log(algo, digest);
  console.log(algo + "-static",
    Bun.CryptoHasher.hash(algo, "hello", "hex") === digest);
}
console.log("MD5-class", Bun.MD5.hash("hello", "hex"));
console.log("SHA256-class", Bun.SHA256.hash("hello", "hex"));
console.log("digest-buffer",
  Bun.CryptoHasher.hash("sha256", "hello").length,
  Buffer.isBuffer(Bun.CryptoHasher.hash("sha256", "hello")));
console.log("digest-b64",
  Bun.CryptoHasher.hash("sha256", "hello", "base64"));
try {
  new Bun.CryptoHasher("nope-algo");
  console.log("bad-algo", "no-throw");
} catch (e) {
  console.log("bad-algo", e.message);
}
// Password: roundtrip shape + verify of Bun-generated hashes
// (interop proof in both directions).
const argonHash = await Bun.password.hash("hunter2",
  { algorithm: "argon2id", memoryCost: 1024, timeCost: 2 });
console.log("argon", argonHash.startsWith("$argon2id$v=19$m=1024,t=2,p=1$"),
  await Bun.password.verify("hunter2", argonHash),
  await Bun.password.verify("wrong", argonHash));
const bcryptHash = await Bun.password.hash("hunter2",
  { algorithm: "bcrypt", cost: 4 });
console.log("bcrypt", bcryptHash.startsWith("$2b$04$"),
  bcryptHash.length,
  await Bun.password.verify("hunter2", bcryptHash),
  await Bun.password.verify("wrong", bcryptHash));
console.log("verify-bun-argon", await Bun.password.verify("hunter2",
  "$argon2id$v=19$m=1024,t=2,p=1$9jFefi4yaaOYZFXkeX6S8xkxqCVAEee/OoJbiNeQyP8$DOhCSQbHVIum6GxCR9LYzvv53quwT4fYJ9aCudbQCT8"));
console.log("verify-bun-bcrypt", await Bun.password.verify("hunter2",
  "$2b$04$d.KGXG93/0KSWwcXLmjLQerXt3AYCELhB8TCmcw4rrrGAww1ikLZO"));
console.log("hashSync", Bun.password.hashSync("hunter2",
  { algorithm: "bcrypt", cost: 4 }).startsWith("$2b$04$"));
try {
  await Bun.password.verify("x", "notahash");
  console.log("verify-bad", "no-throw");
} catch (e) {
  console.log("verify-bad", e.message);
}
