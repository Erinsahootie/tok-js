// Bun shape + Bun.file/write (differential vs Bun 1.4.4)
console.log("version-type", typeof Bun.version,
  Bun.version.split(".").length);
console.log("revision-type", typeof Bun.revision,
  Bun.revision.length > 0);
console.log("argv", Bun.argv.length, Bun.argv[2], Bun.argv[3],
  Bun.argv[1].endsWith("bun_01-shape-file.mjs"));
console.log("main", Bun.main.endsWith("bun_01-shape-file.mjs"));
console.log("env", Bun.env.TOK_RT_TEST);
const dir = "/tmp/tok-rt5-bun";
Bun.spawnSync(["rm", "-rf", dir]);
console.log("write-createPath",
  await Bun.write(dir + "/hello.txt", "hello bun", { createPath: true }));
const f = Bun.file(dir + "/hello.txt");
console.log("file", f instanceof Blob, f.size, f.type,
  f.name.endsWith("hello.txt"), await f.exists(), await f.text());
console.log("slice", await f.slice(0, 5).text(), f.slice(6).size);
console.log("bytes", Array.from(await f.bytes()).join(","));
console.log("arrayBuffer", (await f.arrayBuffer()).byteLength);
await Bun.write(dir + "/data.json", JSON.stringify({ answer: 42 }));
const jf = Bun.file(dir + "/data.json");
console.log("json", jf.type, (await jf.json()).answer);
console.log("write-blob", await Bun.write(dir + "/blob.txt",
  new Blob(["blob-data"])));
console.log("blob-text", await Bun.file(dir + "/blob.txt").text());
console.log("write-response", await Bun.write(dir + "/resp.txt",
  new Response("resp-data")));
console.log("resp-text", await Bun.file(dir + "/resp.txt").text());
const missing = Bun.file(dir + "/nope.txt");
console.log("missing", missing.size, await missing.exists());
const sink = Bun.file(dir + "/sink.txt").writer();
sink.write("a");
sink.write("b");
await sink.end();
console.log("sink", await Bun.file(dir + "/sink.txt").text());
console.log("which", Bun.which("echo").endsWith("/echo"),
  Bun.which("nope-xyz-rt5"));
console.log("sleep-type", typeof Bun.sleep, typeof Bun.sleepSync);
await Bun.sleep(1);
Bun.sleepSync(1);
console.log("slept", true);
console.log("nanoseconds", typeof Bun.nanoseconds(),
  Bun.nanoseconds() > 0);
console.log("escapeHTML", Bun.escapeHTML("<a>&\"'"));
console.log("deepEquals", Bun.deepEquals({ a: [1, 2] }, { a: [1, 2] }),
  Bun.deepEquals({ a: 1 }, { a: 2 }));
Bun.spawnSync(["rm", "-rf", dir]);
