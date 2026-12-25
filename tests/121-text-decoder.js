// TextDecoder/TextEncoder Node shape: maximal-subpart
// U+FFFD replacement, UTF-16 lone-surrogate handling and
// streaming holds, label/options/brand/decode-argument
// wording, enumerable prototype members. Encodings beyond
// utf-8/utf-16le/utf-16be/windows-1252 (shift_jis, gbk,
// ...) are not implemented and throw RangeError.
function t(label, fn) {
  try { console.log(label, JSON.stringify(fn())); }
  catch (e) { console.log(label, e.name + ": " + e.message); }
}
const u8 = a => new Uint8Array(a);
const cps = s => [...s].map(c => c.codePointAt(0).toString(16)).join(" ");
for (const lab of ["utf-8", " UTF8 ", "utf-16", "utf-16be",
                   "windows-1252", "iso-8859-1", "ascii",
                   "ansi_x3.4-1968", "utf-7", "replacement",
                   "csiso2022kr", "", 123, null])
  t("label " + String(lab), () => new TextDecoder(lab).encoding);
t("no-new", () => TextDecoder());
t("encoder no-new", () => TextEncoder());
t("opts prim", () => new TextDecoder("utf-8", 5).fatal);
t("opts string", () => new TextDecoder("utf-8", "x").fatal);
t("brand decode", () => TextDecoder.prototype.decode.call({}));
t("brand fatal", () =>
  Object.getOwnPropertyDescriptor(TextDecoder.prototype, "fatal")
    .get.call({}));
t("brand encode", () => TextEncoder.prototype.encode.call({}));
t("decode null", () => new TextDecoder().decode(null));
t("decode string", () => new TextDecoder().decode("hi"));
t("decode array", () => new TextDecoder().decode([104, 105]));
t("decode opts prim", () => new TextDecoder().decode(u8([97]), 5));
console.log("proto keys", Object.keys(TextDecoder.prototype),
            Object.keys(TextEncoder.prototype),
            TextDecoder.length, TextEncoder.length);
for (const a of [[0xff], [0xc3, 0x28], [0xe2, 0x82], [0xe2, 0x28, 0xa1],
                 [0xf0, 0x9f, 0x92], [0xf0, 0x28, 0x8c, 0x28],
                 [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80],
                 [0xc0, 0xaf], [0xe0, 0x80, 0xaf],
                 [0xf0, 0x80, 0x80, 0xaf],
                 [0x61, 0xf1, 0x80, 0x80, 0xe1, 0x80, 0xc2, 0x62]])
  console.log("utf8", a.join(","), cps(new TextDecoder().decode(u8(a))));
let d = new TextDecoder();
console.log("stream invalid", JSON.stringify(
  d.decode(u8([0xe2, 0x28]), { stream: true })),
  JSON.stringify(d.decode(u8([0x61]))));
d = new TextDecoder();
console.log("bom split", JSON.stringify(
  d.decode(u8([0xef]), { stream: true })),
  JSON.stringify(d.decode(u8([0xbb, 0xbf, 0x61]))));
t("fatal", () =>
  new TextDecoder("utf-8", { fatal: true }).decode(u8([0xff])));
for (const [lab, a] of [["utf-16le", [0x61, 0, 0x3d, 0xd8, 0, 0xde]],
                        ["utf-16le", [0, 0xd8]], ["utf-16le", [0, 0xdc]],
                        ["utf-16be", [0xd8, 0]], ["utf-16le", [0x61]]])
  console.log(lab, a.join(","), cps(new TextDecoder(lab).decode(u8(a))));
d = new TextDecoder("utf-16le");
console.log("u16 surrogate stream", JSON.stringify(
  d.decode(u8([0x3d, 0xd8]), { stream: true })),
  JSON.stringify(d.decode(u8([0, 0xde]))));
d = new TextDecoder("utf-16le");
console.log("u16 surrogate odd stream", JSON.stringify(
  d.decode(u8([0x3d, 0xd8, 0]), { stream: true })),
  JSON.stringify(d.decode(u8([0xde]))));
t("u16 fatal lone", () =>
  new TextDecoder("utf-16le", { fatal: true }).decode(u8([0, 0xd8])));
t("u16be fatal odd", () =>
  new TextDecoder("utf-16be", { fatal: true }).decode(u8([0x61])));
console.log("1252", cps(new TextDecoder("windows-1252").decode(
  u8(Array.from({ length: 32 }, (_, i) => 0x80 + i)))));
