// Round 169 (Node util): parseArgs single-character options
// act as their own short form, values has a null prototype,
// unknown short options name one dash; util.types.isProxy
// sees real proxies.
const util = require("node:util");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.code, e.message); }
}
t("short own name", () => util.parseArgs({
  args: ["--foo=bar", "-x", "pos"],
  options: { foo: { type: "string" }, x: { type: "boolean" } },
  allowPositionals: true }));
t("short string", () => util.parseArgs({
  args: ["-s", "v"], options: { s: { type: "string" } } }));
t("explicit short wins", () => util.parseArgs({
  args: ["-f"],
  options: { foo: { type: "boolean", short: "f" },
             f: { type: "string" } } }));
t("values proto", () =>
  Object.getPrototypeOf(util.parseArgs({ args: [], options: {} })
    .values));
t("unknown short", () => util.parseArgs({ args: ["-z"], options: {} }));
t("unknown long", () =>
  util.parseArgs({ args: ["--nope"], options: {} }));
t("isProxy", () => [
  util.types.isProxy(new Proxy({}, {})),
  util.types.isProxy(new Proxy(function () {}, {})),
  util.types.isProxy({}), util.types.isProxy(null),
  util.types.isProxy(1)]);
const revocable = Proxy.revocable({}, {});
revocable.revoke();
t("isProxy revoked", () => util.types.isProxy(revocable.proxy));
