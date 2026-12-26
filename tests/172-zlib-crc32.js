// Round 172 (Node zlib.crc32): IEEE CRC-32 of string/Buffer/
// TypedArray/DataView with optional initial value.
const zlib = require("node:zlib");
console.log(zlib.crc32("hello"));
console.log(zlib.crc32(Buffer.from("hello")));
console.log(zlib.crc32("hello", 123));
console.log(zlib.crc32(new Uint8Array([104, 105])));
console.log(zlib.crc32(""));
console.log(zlib.crc32(new DataView(new Uint8Array([104, 105]).buffer)));
try { zlib.crc32(1); } catch (e) { console.log(e.code, e.message); }
