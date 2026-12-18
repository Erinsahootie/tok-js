// Bun.spawn / spawnSync (differential vs Bun 1.4.4)
const sync = Bun.spawnSync(["echo", "hi sync"]);
console.log("sync", sync.exitCode, sync.success,
  sync.stdout.toString().trim(), sync.stderr.toString(),
  sync.pid > 0, Object.keys(sync).sort().join(","));
const sync2 = Bun.spawnSync({
  cmd: ["sh", "-c", "echo out; echo err >&2; exit 3"],
  stdout: "pipe", stderr: "pipe"
});
console.log("sync2", sync2.exitCode, sync2.success,
  sync2.stdout.toString().trim(), sync2.stderr.toString().trim());
const syncEnv = Bun.spawnSync(
  ["sh", "-c", "echo $FOO; pwd"],
  { env: { FOO: "only" }, cwd: "/tmp" });
console.log("sync-env-cwd", syncEnv.stdout.toString().trim()
  .split("\n").join("|"));
const syncStdin = Bun.spawnSync(["cat"],
  { stdin: new Blob(["blob-in"]) });
console.log("sync-stdin-blob", syncStdin.stdout.toString());
const syncStdin2 = Bun.spawnSync(["cat"],
  { stdin: new TextEncoder().encode("bytes-in") });
console.log("sync-stdin-bytes", syncStdin2.stdout.toString());
try {
  Bun.spawnSync(["nonexistent-cmd-xyz-rt5"]);
  console.log("sync-missing", "no-throw");
} catch (e) {
  console.log("sync-missing", e.code, e.errno);
}
const proc = Bun.spawn(["echo", "hi async"],
  { stdout: "pipe", stderr: "pipe" });
console.log("spawn-pid", proc.pid > 0, proc.exitCode);
console.log("spawn-out",
  (await new Response(proc.stdout).text()).trim());
console.log("spawn-exited", await proc.exited, proc.exitCode,
  proc.signalCode, proc.killed);
const cat = Bun.spawn(["cat"], { stdin: "pipe", stdout: "pipe" });
cat.stdin.write("piped\n");
cat.stdin.end();
console.log("cat", (await new Response(cat.stdout).text()).trim(),
  await cat.exited);
const sleeper = Bun.spawn(["sh", "-c", "sleep 2"],
  { stdout: "pipe" });
sleeper.kill();
console.log("kill", await sleeper.exited, sleeper.signalCode,
  sleeper.killed);
let onExitArgs = null;
const withCallback = Bun.spawn(["sh", "-c", "exit 7"], {
  stdout: "pipe",
  onExit: (p, code, signal) => { onExitArgs = [code, signal]; }
});
console.log("onExit-exited", await withCallback.exited);
await Bun.sleep(10);
console.log("onExit", JSON.stringify(onExitArgs));
