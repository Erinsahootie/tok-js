// Buffer encodings / alloc / concat / slice / int read-write
console.log(Buffer.from("hello").toString(),
  Buffer.from("hello").toString("base64"),
  Buffer.from("aGVsbG8=", "base64").toString(),
  Buffer.from("68656c6c6f", "hex").toString(),
  Buffer.from("héllo").length, Buffer.from("héllo").toString());
console.log(Buffer.alloc(4).toString("hex"),
  Buffer.alloc(3, 0x61).toString(),
  Buffer.allocUnsafe(2).length,
  Buffer.isBuffer(Buffer.from([])), Buffer.isBuffer(new Uint8Array(1)),
  Buffer.from([1, 2]) instanceof Uint8Array);
console.log(Buffer.concat([Buffer.from("ab"), Buffer.from("cd")]).toString(),
  Buffer.concat([Buffer.from("ab"), Buffer.from("cd")], 3).toString(),
  Buffer.byteLength("héllo"), Buffer.isEncoding("utf8"),
  Buffer.isEncoding("nope"));
const shared = Buffer.from("hello");
const slice = shared.slice(1, 3);
slice[0] = 0x61;
console.log("slice-shares", shared.toString(), slice.toString(),
  shared.subarray(2).toString());
const nums = Buffer.alloc(16);
nums.writeUInt16LE(0x1234, 0);
nums.writeUInt32BE(0xdeadbeef, 2);
nums.writeInt8(-5, 6);
nums.writeFloatLE(1.5, 8);
nums.writeDoubleBE(Math.PI, 8);
console.log(nums.readUInt16LE(0).toString(16),
  nums.readUInt32BE(2).toString(16), nums.readInt8(6),
  nums.readDoubleBE(8) === Math.PI);
const big = Buffer.alloc(8);
big.writeBigUInt64LE(9007199254740993n, 0);
console.log(big.readBigUInt64LE(0).toString(), big.toString("hex"));
console.log(Buffer.from("hello world").indexOf("world"),
  Buffer.from("hello").includes("ell"),
  Buffer.from("abcabc").lastIndexOf("bc"),
  Buffer.compare(Buffer.from("a"), Buffer.from("b")),
  Buffer.from("x").equals(Buffer.from("x")));
console.log(JSON.stringify(Buffer.from("hi")),
  Buffer.from("hi").toJSON().type, Buffer.from("hi").toJSON().data.join(","));
console.log(Buffer.from([0xff, 0xfe]).toString("latin1").charCodeAt(0),
  Buffer.from("AB", "utf16le").length,
  Buffer.from([65, 0, 66, 0]).toString("utf16le"));
const filled = Buffer.alloc(6);
filled.fill("ab");
console.log(filled.toString(), filled.copy(Buffer.alloc(6)));
console.log(Buffer.from("hello").write("XY", 1), (() => {
  const b = Buffer.from("hello"); b.write("XY", 1); return b.toString();
})());
