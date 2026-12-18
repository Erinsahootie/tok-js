// TextEncoder / TextDecoder
const enc = new TextEncoder();
const bytes = enc.encode("héllo €😀");
console.log(bytes.length, bytes instanceof Uint8Array, enc.encoding);
console.log(new TextDecoder().decode(bytes));
console.log(new TextDecoder("utf-8").encoding);
const dest = new Uint8Array(10);
const result = enc.encodeInto("abc", dest);
console.log(result.read, result.written, dest.slice(0, 3).join(","));
console.log(new TextDecoder().decode(new Uint8Array([0xef, 0xbb, 0xbf, 65])));
console.log(new TextDecoder("utf-16le").decode(
  new Uint8Array([72, 0, 105, 0])));
console.log(new TextDecoder("iso-8859-1").decode(
  new Uint8Array([99, 97, 102, 233])));
try {
  new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array([0xff]));
  console.log("no-throw");
} catch (e) { console.log("fatal", e.name); }
console.log(new TextDecoder().decode(new Uint8Array([0xff])).length);
try { new TextDecoder("bogus-label"); console.log("no-throw"); }
catch (e) { console.log("label", e.name); }
// streaming decode split across chunks
const dec = new TextDecoder();
const euro = enc.encode("€");
console.log(dec.decode(euro.slice(0, 1), { stream: true }) === "",
  dec.decode(euro.slice(1)));
