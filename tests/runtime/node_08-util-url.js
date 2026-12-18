// util / url / assert / querystring / string_decoder
const util = require("node:util");
const url = require("node:url");
const assert = require("node:assert");
const querystring = require("node:querystring");
const { StringDecoder } = require("node:string_decoder");
console.log(util.format("%s %d %i %f %%", "a", 42, 3.9, 1.5));
console.log(util.format("%j", { x: 1 }), util.format("%s", "only"));
console.log(util.inspect({ a: [1, "s"] }), util.inspect("str"),
  util.inspect(null), util.inspect(Buffer.from("hi")));
console.log(util.types.isDate(new Date()), util.types.isRegExp(/x/),
  util.types.isPromise(Promise.resolve()),
  util.types.isUint8Array(new Uint8Array(1)),
  util.types.isMap(new Map()), util.types.isNativeError(new Error()));
async function main() {
  const read = util.promisify((value, callback) => {
    callback(null, value * 2);
  });
  console.log("promisify", await read(21));
  const fail = util.promisify((callback) => callback(new Error("nope")));
  try { await fail(); console.log("no-throw"); }
  catch (e) { console.log("promisify-err", e.message); }
  console.log("deep-equal", util.isDeepStrictEqual(
    { a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }),
    util.isDeepStrictEqual({ a: 1 }, { a: 2 }));
  const filePath = url.fileURLToPath("file:///a/b%20c.txt");
  console.log("file-url", filePath,
    url.pathToFileURL("/a/b c.txt").href);
  console.log("url-module", typeof url.URL, typeof url.URLSearchParams,
    new url.URL("https://example.com/x").hostname);
  assert.strictEqual(1, 1);
  assert.deepStrictEqual([1, 2], [1, 2]);
  assert.ok(true);
  assert.throws(() => { throw new TypeError("bad"); }, TypeError);
  try {
    assert.strictEqual(1, 2);
    console.log("no-throw");
  } catch (e) { console.log("assert", e.name, e.code, e.operator); }
  console.log("querystring",
    JSON.stringify(querystring.parse("a=1&b=two&a=3")),
    querystring.stringify({ a: "1", b: "two words" }));
  const decoder = new StringDecoder("utf8");
  const bytes = Buffer.from("héllo");
  console.log("decoder", decoder.write(bytes.subarray(0, 2)) +
    decoder.write(bytes.subarray(2)) + decoder.end());
}
main();
