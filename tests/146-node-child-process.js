// Round 146 (Node child_process): spawn/exec/execFile and
// sync variants over the host spawn ops; fork without IPC.
const cp = require("child_process");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("shape", () => [typeof cp.spawn, typeof cp.exec, typeof cp.execFile,
  typeof cp.spawnSync, typeof cp.execSync, typeof cp.fork]);
t("execSync", () => cp.execSync("printf hi", { encoding: "utf8" }));
t("spawnSync", () => {
  const r = cp.spawnSync("/bin/sh",
    ["-c", "printf out; printf err >&2; exit 3"], { encoding: "utf8" });
  return [r.status, r.signal, r.stdout, r.stderr, r.pid > 0,
    r.output[1], r.output[2]];
});
t("execFileSync", () => cp.execFileSync("/bin/sh",
  ["-c", "printf file"], { encoding: "utf8" }));
t("execSync failure", () => {
  try {
    cp.execSync("/bin/sh -c 'printf oops; exit 2'", { encoding: "utf8" });
    return "ok";
  } catch (e) {
    return [e.status, String(e.stdout), e.message.includes("Command failed")];
  }
});
(async () => {
  const execResult = await new Promise((resolve) => {
    cp.exec("printf execout", (error, stdout, stderr) => {
      resolve([error, stdout, stderr]);
    });
  });
  console.log("exec", JSON.stringify(execResult));
  const child = cp.spawn("/bin/sh", ["-c", "cat"],
    { stdio: ["pipe", "pipe", "pipe"] });
  const events = [];
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (data) => events.push("data:" + data));
  child.on("close", (code, signal) => {
    events.push("close:" + code + ":" + signal);
    console.log("spawn", JSON.stringify(events));
  });
  child.stdin.end("hello-child");
  const missing = cp.spawn("tok-js-no-such-command-xyz", []);
  missing.on("error", (error) => {
    console.log("spawn enoent", JSON.stringify(
      [error.code, error.syscall]));
  });
  missing.on("close", (code) => {
    console.log("spawn enoent close", JSON.stringify(code));
  });
})();
