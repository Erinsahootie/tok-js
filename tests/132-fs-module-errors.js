// fs/module/URL error wording (Node shape): strerror text
// in fs errors with syscall/path/dest, readFile on a
// directory is EISDIR read, numeric fd paths for
// readFileSync, require stack names the requiring file,
// unknown node: builtin, Invalid URL code, querystring
// unescape keeps + (parse converts it), URLSearchParams
// stringifies non-object initializers, atob/btoa Node
// message in the CLI, EventEmitter symbol eventNames and
// unhandled-error code.
const fs = require("fs");
function t(name, fn) {
  try { console.log(name, JSON.stringify(fn())); }
  catch (e) {
    console.log(name, "ERR", e.constructor.name,
                JSON.stringify(e.message), e.code || "",
                e.errno, e.syscall || "",
                JSON.stringify(e.path), JSON.stringify(e.dest));
  }
}
t("readMissing", () => fs.readFileSync("/nonexistent-xyz.txt",
                                       "utf8"));
t("statMissing", () => fs.statSync("/nonexistent-xyz"));
t("readDir", () => fs.readFileSync("/tmp", "utf8"));
t("writeDir", () => fs.writeFileSync("/tmp", "x"));
t("mkdirExist", () => fs.mkdirSync("/tmp"));
t("rmdirMissing", () => fs.rmdirSync("/nonexistent-xyz"));
t("unlinkDir", () => fs.unlinkSync("/tmp"));
t("copyMissing", () => fs.copyFileSync("/nonexistent-xyz",
                                       "/tmp/xyz-dest"));
t("readdirFile", () => fs.readdirSync("/etc/hosts"));
t("accessMissing", () => fs.accessSync("/nonexistent-xyz"));
t("openMissing", () => fs.openSync("/nonexistent-xyz", "r"));
t("readBadFd", () => fs.readFileSync(12345, "utf8"));
t("readFd", () => {
  const fd = fs.openSync(__filename, "r");
  const text = fs.readFileSync(fd, "utf8");
  fs.closeSync(fd);
  return text.includes("fs/module/URL");
});
t("existsBad", () => fs.existsSync(123));
t("requireMissing", () => require("./bogus-xyz"));
t("requireMissingAbs", () => require("/bogus-xyz/mod"));
t("requireUnknownBuiltin", () => require("node:bogusxyz"));
t("requireUnknownBare", () => require("bogus-pkg-xyz"));
t("urlBad", () => new URL("not a url"));
t("urlBad2", () => new URL("/p"));
t("qsUnescape", () => require("querystring")
  .unescape("a+b%20c%zz"));
t("qsParsePlus", () => require("querystring")
  .parse("a=hello+world&b=%2B"));
t("uspNum", () => new URLSearchParams(123).toString());
t("uspBool", () => new URLSearchParams(true).toString());
t("uspNull", () => new URLSearchParams(null).toString());
t("uspUndef", () => new URLSearchParams(undefined).toString());
t("atobBad", () => atob("!!!"));
t("btoaBad", () => btoa("Ā"));
t("eeSymbolNames", () => {
  const { EventEmitter } = require("events");
  const e = new EventEmitter();
  e.on(Symbol("s"), () => {});
  e.on("a", () => {});
  return e.eventNames().map(String);
});
t("eeErrorNoArg", () => {
  const { EventEmitter } = require("events");
  new EventEmitter().emit("error");
});
t("eeErrorStr", () => {
  const { EventEmitter } = require("events");
  new EventEmitter().emit("error", "oops");
});
