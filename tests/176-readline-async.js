// Round 176 (Node readline): interfaces are async iterable;
// readline/promises question() returns a Promise.
const readline = require("node:readline");
const readlinePromises = require("node:readline/promises");
const { Readable } = require("node:stream");
(async () => {
  const rl = readline.createInterface({
    input: Readable.from(["line1\nli", "ne2\r\nlast"]),
    terminal: false
  });
  const lines = [];
  for await (const line of rl) lines.push(line);
  console.log("lines", JSON.stringify(lines));
  const rl2 = readlinePromises.createInterface({
    input: Readable.from(["answer\n"]),
    terminal: false
  });
  console.log("question", await rl2.question("? "));
  rl2.close();
  const rl3 = readline.createInterface({
    input: Readable.from(["one\ntwo\n"]),
    terminal: false
  });
  const seen = [];
  rl3.on("line", line => seen.push(line));
  await new Promise(resolve => rl3.on("close", resolve));
  console.log("events", JSON.stringify(seen));
})();
