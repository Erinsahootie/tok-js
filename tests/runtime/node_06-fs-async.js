// fs callback + promises + streams
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
async function main() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "tok-node-test-"));
  try {
    const file = path.join(dir, "async.txt");
    await fsp.writeFile(file, "async-data");
    console.log("promises", await fsp.readFile(file, "utf8"));
    await fsp.appendFile(file, "!");
    const stat = await fsp.stat(file);
    console.log("promises-stat", stat.isFile(), stat.size);
    console.log("promises-readdir", (await fsp.readdir(dir)).join(","));
    await new Promise((resolve, reject) => {
      fs.readFile(file, "utf8", (err, data) => {
        if (err) reject(err);
        else { console.log("callback", data); resolve(); }
      });
    });
    await new Promise((resolve) => {
      fs.stat(path.join(dir, "missing"), (err) => {
        console.log("callback-err", err && err.code);
        resolve();
      });
    });
    const handle = await fsp.open(file, "r");
    console.log("handle", (await handle.readFile("utf8")),
      (await handle.stat()).size);
    await handle.close();
    const chunks = [];
    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(file, { encoding: "utf8" });
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", resolve);
      stream.on("error", reject);
    });
    console.log("read-stream", chunks.join(""));
    const outFile = path.join(dir, "out.txt");
    await new Promise((resolve, reject) => {
      const stream = fs.createWriteStream(outFile);
      stream.on("error", reject);
      stream.on("finish", resolve);
      stream.write("streamed-");
      stream.end("out");
    });
    console.log("write-stream", await fsp.readFile(outFile, "utf8"));
    await fsp.access(file);
    console.log("access-ok");
    try {
      await fsp.readFile(path.join(dir, "missing"));
      console.log("no-throw");
    } catch (e) { console.log("promises-missing", e.code); }
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
    console.log("cleaned", !fs.existsSync(dir));
  }
}
main();
