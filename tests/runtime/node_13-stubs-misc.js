// honest stubs + zlib/crypto/dns/tty/readline/vm/misc modules
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const dns = require("node:dns");
const net = require("node:net");
const tty = require("node:tty");
const vm = require("node:vm");
const readline = require("node:readline");
const { Readable } = require("node:stream");
console.log("zlib", zlib.gunzipSync(zlib.gzipSync("zlib-data")).toString(),
  zlib.inflateSync(zlib.deflateSync("deflate-data")).toString());
console.log("crypto", crypto.randomBytes(16).length,
  crypto.randomUUID().length, crypto.randomInt(10) >= 0,
  crypto.timingSafeEqual(Buffer.from("aa"), Buffer.from("aa")),
  crypto.timingSafeEqual(Buffer.from("aa"), Buffer.from("ab")));
console.log("crypto-hash-type", typeof crypto.createHash);
console.log("net", net.isIP("127.0.0.1"), net.isIP("::1"),
  net.isIP("nope"), net.isIPv4("10.0.0.1"), net.isIPv6("fe80::1"));
console.log("child-process-type",
  typeof require("node:child_process").spawn,
  typeof net.createServer);
console.log("tty", tty.isatty(0), tty.isatty(1));
console.log("vm", vm.runInThisContext("1 + 2"),
  new vm.Script("40 + 2").runInThisContext());
console.log("worker", require("node:worker_threads").isMainThread,
  require("node:worker_threads").parentPort);
async function main() {
  const lookup = await dns.promises.lookup("localhost");
  console.log("dns", typeof lookup.address, lookup.family === 4 ||
    lookup.family === 6);
  const lines = [];
  const rl = readline.createInterface({
    input: Readable.from(["first\nsecond\n"])
  });
  rl.on("line", (line) => lines.push(line));
  await new Promise((resolve) => rl.on("close", resolve));
  console.log("readline", lines.join(","));
  const als = new (require("node:async_hooks").AsyncLocalStorage)();
  console.log("als", als.run("store-value", () => als.getStore()));
}
main();
