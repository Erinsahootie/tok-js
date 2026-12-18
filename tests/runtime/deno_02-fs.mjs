// Deno fs APIs (differential vs Deno)
const dir = "/tmp/tok-rt5-deno";
try { await Deno.remove(dir, { recursive: true }); } catch (e) {}
await Deno.mkdir(dir + "/sub", { recursive: true });
await Deno.writeTextFile(dir + "/hello.txt", "hello deno");
console.log("readText", await Deno.readTextFile(dir + "/hello.txt"));
console.log("readFile", Array.from(await Deno.readFile(
  dir + "/hello.txt")).join(","));
await Deno.writeFile(dir + "/bin.dat", new Uint8Array([1, 2, 255]));
console.log("writeFile-read",
  Array.from(await Deno.readFile(dir + "/bin.dat")).join(","));
await Deno.writeTextFile(dir + "/hello.txt", "!", { append: true });
console.log("append", await Deno.readTextFile(dir + "/hello.txt"));
const stat = await Deno.stat(dir + "/hello.txt");
console.log("stat", stat.isFile, stat.isDirectory, stat.isSymlink,
  stat.size, stat.mtime instanceof Date, typeof stat.mode,
  typeof stat.ino, stat.isBlockDevice, stat.isSocket);
const dirStat = await Deno.stat(dir);
console.log("stat-dir", dirStat.isFile, dirStat.isDirectory);
const names = [];
for await (const entry of Deno.readDir(dir)) {
  names.push(entry.name + ":" + entry.isFile + ":" +
    entry.isDirectory + ":" + entry.isSymlink);
}
console.log("readDir", names.sort().join("|"));
console.log("readDirSync",
  Array.from(Deno.readDirSync(dir)).map((e) => e.name)
    .sort().join(","));
console.log("sync", Deno.readTextFileSync(dir + "/hello.txt"),
  Deno.statSync(dir + "/hello.txt").size);
await Deno.copyFile(dir + "/hello.txt", dir + "/copy.txt");
console.log("copy", await Deno.readTextFile(dir + "/copy.txt"));
await Deno.rename(dir + "/copy.txt", dir + "/renamed.txt");
console.log("rename", await Deno.readTextFile(dir + "/renamed.txt"));
console.log("realPath", (await Deno.realPath(dir)).endsWith("tok-rt5-deno"));
try {
  await Deno.readTextFile(dir + "/nope.txt");
  console.log("notfound", "no-throw");
} catch (e) {
  console.log("notfound", e.name, e instanceof Deno.errors.NotFound,
    e.message);
}
try {
  await Deno.mkdir(dir + "/hello.txt");
  console.log("mkdir-exists", "no-throw");
} catch (e) {
  console.log("mkdir-exists", e.name,
    e instanceof Deno.errors.AlreadyExists);
}
try {
  await Deno.remove(dir + "/sub");
  console.log("remove-empty-dir", "removed");
} catch (e) {
  console.log("remove-empty-dir", e.name);
}
await Deno.remove(dir, { recursive: true });
try {
  await Deno.stat(dir);
  console.log("removed", "still-there");
} catch (e) {
  console.log("removed", e.name);
}
const tempDir = await Deno.makeTempDir({ prefix: "rt5-" });
console.log("makeTempDir", (await Deno.stat(tempDir)).isDirectory);
await Deno.remove(tempDir, { recursive: true });
