// Deno.Command / ChildProcess (differential vs Deno)
const cmd = new Deno.Command("echo",
  { args: ["hi cmd"], stdout: "piped", stderr: "piped" });
console.log("command-proto",
  Object.getOwnPropertyNames(Object.getPrototypeOf(cmd))
    .sort().join(","));
const out = await cmd.output();
console.log("output", out.code, out.success, out.signal,
  new TextDecoder().decode(out.stdout).trim(),
  out.stdout instanceof Uint8Array);
const sync = new Deno.Command("sh", {
  args: ["-c", "echo o; echo e >&2; exit 3"],
  stdout: "piped", stderr: "piped"
}).outputSync();
console.log("outputSync", sync.code, sync.success,
  new TextDecoder().decode(sync.stdout).trim(),
  new TextDecoder().decode(sync.stderr).trim());
const envOut = await new Deno.Command("sh", {
  args: ["-c", "echo $FOO; pwd"],
  env: { FOO: "cmd-env" }, cwd: "/tmp", stdout: "piped"
}).output();
console.log("env-cwd",
  new TextDecoder().decode(envOut.stdout).trim()
    .split("\n").join("|"));
const child = new Deno.Command("cat",
  { stdin: "piped", stdout: "piped", stderr: "piped" }).spawn();
console.log("child", child.pid > 0, typeof child.status.then,
  typeof child.kill, typeof child.output);
const writer = child.stdin.getWriter();
await writer.write(new TextEncoder().encode("piped-in\n"));
await writer.close();
const childOut = await child.output();
console.log("child-out", childOut.code,
  new TextDecoder().decode(childOut.stdout).trim());
const status = await child.status;
console.log("child-status", status.success, status.code,
  status.signal);
const sleeper = new Deno.Command("sh",
  { args: ["-c", "sleep 2"] }).spawn();
sleeper.kill();
const killStatus = await sleeper.status;
console.log("kill", killStatus.success, killStatus.code,
  killStatus.signal);
try {
  await new Deno.Command("nonexistent-cmd-xyz-rt5").output();
  console.log("missing", "no-throw");
} catch (e) {
  console.log("missing", e.name, e.message);
}
