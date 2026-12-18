// process.stdin/stdout basics (harness feeds stdin)
process.stdout.write("stdout-write\n");
process.stdout.write(Buffer.from("stdout-buffer\n"));
let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { data += chunk; });
process.stdin.on("end", () => {
  console.log("stdin", JSON.stringify(data));
});
