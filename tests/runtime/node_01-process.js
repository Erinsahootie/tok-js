// process shape (argv/env/cwd/exitCode/platform/hrtime/memory)
const path = require("node:path");
console.log("argv", process.argv.length, process.argv[2], process.argv[3],
  path.basename(process.argv[1]));
console.log("env", process.env.TOK_RT_TEST);
process.env.TOK_RT_SET = "set-value";
console.log("env-set", process.env.TOK_RT_SET, "TOK_RT_SET" in process.env);
delete process.env.TOK_RT_SET;
console.log("env-del", process.env.TOK_RT_SET);
console.log("cwd", path.basename(process.cwd()));
console.log("platform", process.platform, process.arch,
  typeof process.pid, process.pid > 0, typeof process.ppid);
console.log("version", process.version[0], typeof process.versions.node,
  typeof process.execPath, process.execPath.length > 0);
console.log("exitCode", process.exitCode);
process.exitCode = 0;
console.log("hrtime", process.hrtime().length,
  typeof process.hrtime.bigint(), process.hrtime.bigint() > 0n);
const mem = process.memoryUsage();
console.log("memory", Object.keys(mem).join(","), mem.rss > 0);
console.log("uptime", typeof process.uptime(), process.uptime() >= 0);
console.log("stdout", typeof process.stdout.write, process.stdout.isTTY,
  process.stdin.isTTY, typeof process.stderr.write);
console.log("global", global === globalThis, typeof Buffer, typeof setImmediate);
console.log("nextTick-type", typeof process.nextTick);
