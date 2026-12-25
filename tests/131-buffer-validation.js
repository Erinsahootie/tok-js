// Buffer argument validation (Node wording/codes): alloc
// size type/range, from() first argument, concat list/length,
// write integer value ranges (was silently wrapping),
// compare/indexOf argument types, swap size codes,
// byteLength unknown encoding falls back to utf8, poolSize,
// buffer.transcode.
function t(name, fn) {
  try { console.log(name, JSON.stringify(fn())); }
  catch (e) {
    console.log(name, "ERR", e.constructor.name, e.message,
                e.code || "");
  }
}
t("allocNeg", () => Buffer.alloc(-1).length);
t("allocStr", () => Buffer.alloc("x").length);
t("allocFrac", () => Buffer.alloc(2.9).length);
t("allocUnsafeNeg", () => Buffer.allocUnsafe(-1).length);
t("allocFillStr", () => Buffer.alloc(4, "ab").toString());
t("fromNum", () => Buffer.from(123));
t("fromNull", () => Buffer.from(null));
t("fromUndef", () => Buffer.from(undefined));
t("fromBadEnc", () => Buffer.from("x", "bogus"));
t("concatLenStr", () => Buffer.concat([Buffer.from("a")], "x"));
t("concatNonBuf", () => Buffer.concat(["a"]));
t("concatNotArr", () => Buffer.concat("a"));
t("concatOk", () => Buffer.concat(
  [Buffer.from("ab"), Buffer.from("cd")], 3).toString());
t("writeU8Range", () => Buffer.alloc(2).writeUInt8(256, 0));
t("writeU8Neg", () => Buffer.alloc(2).writeUInt8(-1, 0));
t("writeI8Range", () => Buffer.alloc(2).writeInt8(128, 0));
t("writeI16Range", () => Buffer.alloc(2).writeInt16LE(32768, 0));
t("writeU32Range", () => Buffer.alloc(4).writeUInt32BE(2 ** 32, 0));
t("writeU8Ok", () => {
  const b = Buffer.alloc(2);
  return [b.writeUInt8(255, 0), b[0]];
});
t("writeUIntLE", () => Buffer.alloc(3).writeUIntLE(0x1000000, 0, 3));
t("writeIntLE", () => Buffer.alloc(3).writeIntLE(0x800000, 0, 3));
t("readOffset", () => Buffer.alloc(2).readUInt8(2));
t("byteLengthEnc", () => Buffer.byteLength("hi", "bogus"));
t("byteLengthOk", () => Buffer.byteLength("héllo", "utf8"));
t("compareBad", () => Buffer.compare(Buffer.from("a"), "b"));
t("compareBad1", () => Buffer.compare("a", Buffer.from("b")));
t("indexOfBad", () => Buffer.from("hi").indexOf({}));
t("swap16Odd", () => Buffer.alloc(3).swap16());
t("swap32Odd", () => Buffer.alloc(6).swap32());
t("poolSize", () => Buffer.poolSize);
t("transcode", () => {
  const { transcode } = require("buffer");
  return transcode(Buffer.from("héllo", "utf8"),
                   "utf8", "latin1").toString("latin1");
});
t("fillBadType", () => Buffer.alloc(3).fill({}));
