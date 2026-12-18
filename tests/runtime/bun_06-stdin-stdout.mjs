// Bun.stdin/stdout/stderr (differential vs Bun; harness feeds
// stdin "stdin-line\nsecond\n")
console.log("stdio-types", Bun.stdin instanceof Blob,
  Bun.stdout instanceof Blob, typeof Bun.stdout.write,
  typeof Bun.stderr.write);
await Bun.write(Bun.stdout, "to-stdout\n");
console.log("stdin-text", JSON.stringify(await Bun.stdin.text()));
