// path + os
const path = require("node:path");
const os = require("node:os");
console.log(path.join("a", "b", "..", "c"), path.join("/a", "/b"),
  path.normalize("a//b/../c/"), path.resolve("/a", "b", "../c"));
console.log(path.dirname("/a/b/c.txt"), path.basename("/a/b/c.txt"),
  path.basename("/a/b/c.txt", ".txt"), path.extname("a.tar.gz"),
  path.extname(".hidden"), path.isAbsolute("/x"), path.isAbsolute("x"));
console.log(JSON.stringify(path.parse("/a/b.txt")),
  path.format({ dir: "/a", name: "b", ext: ".txt" }),
  path.relative("/a/b", "/a/c/d"), path.sep, path.delimiter);
console.log(path.posix.join("a", "b"), path.win32.join("a", "b"),
  path.win32.basename("C:\\a\\b.txt"), path.win32.sep,
  path.win32.dirname("C:\\a\\b.txt"));
console.log(os.platform(), os.arch(), os.type(), typeof os.release(),
  os.EOL === "\n", os.devNull);
console.log(typeof os.homedir(), os.homedir().length > 0,
  typeof os.tmpdir(), os.tmpdir().length > 0, typeof os.hostname());
const cpus = os.cpus();
console.log(Array.isArray(cpus), cpus.length > 0,
  typeof cpus[0].model, typeof cpus[0].speed,
  typeof cpus[0].times.user, typeof cpus[0].times.idle);
console.log(os.totalmem() > 0, os.freemem() >= 0,
  os.totalmem() >= os.freemem(), typeof os.uptime(),
  Array.isArray(os.loadavg()), os.loadavg().length);
console.log(typeof os.userInfo().username, os.endianness(),
  os.availableParallelism() > 0);
const ifaces = os.networkInterfaces();
console.log(typeof ifaces, Object.keys(ifaces).length > 0);
