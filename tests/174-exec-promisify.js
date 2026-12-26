// Round 174 (Node child_process): util.promisify(exec) and
// promisify(execFile) resolve {stdout, stderr}; failures
// reject with stdout/stderr/code attached.
const { exec, execFile } = require("node:child_process");
const { promisify } = require("node:util");
(async () => {
  const out = await promisify(exec)("echo async");
  console.log("exec", JSON.stringify(out.stdout.trim()),
    JSON.stringify(out.stderr));
  const out2 = await promisify(execFile)("echo", ["file"]);
  console.log("execFile", JSON.stringify(out2.stdout.trim()));
  try {
    await promisify(exec)("echo out; echo err 1>&2; exit 3");
  } catch (e) {
    console.log("fail", e.code, JSON.stringify(e.stdout.trim()),
      JSON.stringify(e.stderr.trim()));
  }
  exec("echo callback", (error, stdout, stderr) => {
    console.log("callback", error, JSON.stringify(stdout.trim()));
  });
})();
