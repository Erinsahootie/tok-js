// Deno.stdin/stdout/stderr + FsFile (differential vs Deno;
// harness feeds stdin)
console.log("stdio-rids", Deno.stdin.rid, Deno.stdout.rid,
  Deno.stderr.rid, typeof Deno.stdout.write,
  typeof Deno.stdout.writeSync, typeof Deno.stdin.read,
  typeof Deno.stdin.readable.getReader);
await Deno.stdout.write(new TextEncoder().encode("deno-stdout\n"));
console.log("writeSync-ret",
  Deno.stdout.writeSync(new TextEncoder().encode("sync-out\n")));
const buf = new Uint8Array(64);
const n = await Deno.stdin.read(buf);
console.log("stdin-read", n,
  JSON.stringify(new TextDecoder().decode(buf.slice(0, n))));
const dir = "/tmp/tok-rt5-deno-file";
try { await Deno.remove(dir, { recursive: true }); } catch (e) {}
await Deno.mkdir(dir, { recursive: true });
await Deno.writeTextFile(dir + "/f.txt", "hello file");
const file = await Deno.open(dir + "/f.txt", { read: true });
const readBuf = new Uint8Array(5);
console.log("fsfile-read", await file.read(readBuf),
  new TextDecoder().decode(readBuf));
console.log("fsfile-seek",
  await file.seek(6, Deno.SeekMode.Start));
const readBuf2 = new Uint8Array(4);
console.log("fsfile-read2", file.readSync(readBuf2),
  new TextDecoder().decode(readBuf2));
console.log("fsfile-stat", (await file.stat()).size,
  (await file.stat()).isFile);
file.close();
const created = await Deno.create(dir + "/created.txt");
console.log("create-write",
  await created.write(new TextEncoder().encode("created-data")));
created.close();
console.log("created-text",
  await Deno.readTextFile(dir + "/created.txt"));
await Deno.remove(dir, { recursive: true });
