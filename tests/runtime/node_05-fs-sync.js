// fs sync in a temp dir (deterministic relative output)
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tok-node-test-"));
try {
  const file = path.join(dir, "hello.txt");
  fs.writeFileSync(file, "hello fs");
  console.log(fs.readFileSync(file, "utf8"),
    fs.readFileSync(file).toString(), fs.existsSync(file),
    fs.existsSync(path.join(dir, "nope")));
  fs.appendFileSync(file, "!");
  const stat = fs.statSync(file);
  console.log(stat.isFile(), stat.isDirectory(), stat.size,
    typeof stat.mtimeMs, stat.mtime instanceof Date);
  fs.mkdirSync(path.join(dir, "sub", "nested"), { recursive: true });
  fs.writeFileSync(path.join(dir, "sub", "a.txt"), "a");
  fs.writeFileSync(path.join(dir, "sub", "b.txt"), "bb");
  console.log(fs.readdirSync(path.join(dir, "sub")).sort().join(","));
  const dirents = fs.readdirSync(path.join(dir, "sub"),
    { withFileTypes: true });
  console.log(dirents.map((d) => d.name + ":" + d.isFile()).sort().join(","));
  const copy = path.join(dir, "copy.txt");
  fs.copyFileSync(file, copy);
  fs.renameSync(copy, path.join(dir, "renamed.txt"));
  console.log(fs.readFileSync(path.join(dir, "renamed.txt"), "utf8"));
  fs.accessSync(file, fs.constants.R_OK);
  console.log("access-ok", fs.constants.F_OK, fs.constants.R_OK);
  try {
    fs.readFileSync(path.join(dir, "missing.txt"));
    console.log("no-throw");
  } catch (e) { console.log("missing", e.code, typeof e.path); }
  try {
    fs.mkdirSync(path.join(dir, "sub"));
    console.log("no-throw");
  } catch (e) { console.log("mkdir-exist", e.code); }
  const fd = fs.openSync(file, "r");
  const buffer = Buffer.alloc(5);
  const bytesRead = fs.readSync(fd, buffer, 0, 5, 0);
  console.log("fd-read", bytesRead, buffer.toString());
  console.log("fstat", fs.fstatSync(fd).size);
  fs.closeSync(fd);
  const fd2 = fs.openSync(path.join(dir, "written.txt"), "w");
  console.log("fd-write", fs.writeSync(fd2, "written-data"));
  fs.fsyncSync(fd2);
  fs.closeSync(fd2);
  console.log(fs.readFileSync(path.join(dir, "written.txt"), "utf8"));
  fs.truncateSync(file, 5);
  console.log("truncated", fs.readFileSync(file, "utf8"));
  fs.unlinkSync(path.join(dir, "renamed.txt"));
  console.log("unlinked", fs.existsSync(path.join(dir, "renamed.txt")));
  console.log("realpath", path.basename(fs.realpathSync(dir)) ===
    path.basename(dir));
  fs.symlinkSync(file, path.join(dir, "link.txt"));
  console.log("symlink", fs.lstatSync(path.join(dir, "link.txt")).isSymbolicLink(),
    fs.readFileSync(path.join(dir, "link.txt"), "utf8"));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("cleaned", !fs.existsSync(dir));
}
