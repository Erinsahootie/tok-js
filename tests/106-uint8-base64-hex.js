// Uint8Array base64/hex (TC39 stage 4): fromBase64 was a
// double-decode (atob output fed back into b64ToBytes) and
// threw on every input; setFromBase64/setFromHex were
// missing; options/string types were unvalidated. Node 24
// lacks the whole family, so this asserts internally and
// prints one identical line either way -- a failed assert
// throws, which the runner sees as an rc/stdout mismatch.
if (typeof Uint8Array.fromBase64 !== "function") {
  console.log("106 ok");
} else {
  const eq = (actual, expected, label) => {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e)
      throw new Error(label + ": got " + a + " want " + e);
  };
  const throws = (fn, cls, label) => {
    try { fn(); } catch (err) {
      if (err instanceof cls) return;
      throw new Error(label + ": threw " + err.name +
        " want " + cls.name);
    }
    throw new Error(label + ": did not throw");
  };
  const arr = (u8) => Array.from(u8);

  // shape: names, lengths, descriptors, Uint8Array only
  const shape = [
    [Uint8Array, "fromBase64", 1],
    [Uint8Array, "fromHex", 1],
    [Uint8Array.prototype, "toBase64", 0],
    [Uint8Array.prototype, "toHex", 0],
    [Uint8Array.prototype, "setFromBase64", 1],
    [Uint8Array.prototype, "setFromHex", 1],
  ];
  for (const [obj, name, len] of shape) {
    const d = Object.getOwnPropertyDescriptor(obj, name);
    eq([typeof d.value, d.value.name, d.value.length,
        d.writable, d.enumerable, d.configurable],
       ["function", name, len, true, false, true],
       "shape " + name);
  }
  eq(["toBase64" in Int8Array.prototype,
      "setFromHex" in Uint8ClampedArray.prototype,
      "fromBase64" in Int8Array], [false, false, false],
     "uint8 only");

  // toBase64 / toHex
  const hi = new Uint8Array([104, 105]);
  eq(hi.toBase64(), "aGk=", "toBase64 hi");
  eq(hi.toBase64({ omitPadding: true }), "aGk", "omitPadding");
  eq(hi.toBase64({ omitPadding: 1 }), "aGk", "omitPadding truthy");
  eq(new Uint8Array(0).toBase64(), "", "toBase64 empty");
  const wild = new Uint8Array([251, 255, 254]);
  eq(wild.toBase64(), "+//+", "toBase64 std alphabet");
  eq(wild.toBase64({ alphabet: "base64url" }), "-__-",
     "toBase64 url alphabet");
  eq(wild.toBase64({ alphabet: undefined }), "+//+",
     "alphabet undefined");
  eq(hi.toHex(), "6869", "toHex");
  eq(new Uint8Array([0, 15, 255]).toHex(), "000fff", "toHex pad");
  eq(new Uint8Array([9, 104, 105, 9]).subarray(1, 3).toBase64(),
     "aGk=", "toBase64 subarray offset");
  throws(() => hi.toBase64({ alphabet: "base64-url" }),
         TypeError, "bad alphabet");
  throws(() => hi.toBase64({ alphabet: null }),
         TypeError, "null alphabet");
  throws(() => hi.toBase64(null), TypeError, "null options");
  throws(() => hi.toBase64("base64url"), TypeError,
         "string options");
  throws(() => Uint8Array.prototype.toBase64.call(
           new Int8Array([104])), TypeError, "int8 receiver");
  throws(() => Uint8Array.prototype.toHex.call({}),
         TypeError, "plain receiver");

  // fromBase64: loose default, whitespace skipped
  eq(arr(Uint8Array.fromBase64("aGk=")), [104, 105], "fromBase64");
  eq(arr(Uint8Array.fromBase64("aGk")), [104, 105], "loose unpadded");
  eq(arr(Uint8Array.fromBase64("aA==")), [104], "fromBase64 1 byte");
  eq(arr(Uint8Array.fromBase64("aA")), [104], "loose 2 chars");
  eq(arr(Uint8Array.fromBase64("")), [], "fromBase64 empty");
  eq(arr(Uint8Array.fromBase64(" aG\nk=\t\r\f")), [104, 105],
     "whitespace skipped");
  eq(arr(Uint8Array.fromBase64("aGk =")), [104, 105],
     "whitespace before pad");
  eq(arr(Uint8Array.fromBase64("-__-",
       { alphabet: "base64url" })), [251, 255, 254], "url decode");
  eq(Uint8Array.fromBase64("aGk=") instanceof Uint8Array, true,
     "fromBase64 instance");
  throws(() => Uint8Array.fromBase64("-__-"), SyntaxError,
         "url chars in std");
  throws(() => Uint8Array.fromBase64("+//+",
           { alphabet: "base64url" }), SyntaxError,
         "std chars in url");
  throws(() => Uint8Array.fromBase64("aGk!"), SyntaxError,
         "invalid char");
  throws(() => Uint8Array.fromBase64("a"), SyntaxError,
         "single char chunk");
  throws(() => Uint8Array.fromBase64("a==="), SyntaxError,
         "pad after 1 char");
  throws(() => Uint8Array.fromBase64("ab="), SyntaxError,
         "single pad for 2 chars");
  throws(() => Uint8Array.fromBase64("ab==x"), SyntaxError,
         "junk after pad");
  throws(() => Uint8Array.fromBase64("abc=="), SyntaxError,
         "double pad for 3 chars");
  throws(() => Uint8Array.fromBase64(123), TypeError,
         "number string");
  throws(() => Uint8Array.fromBase64(new String("aGk=")),
         TypeError, "String object");
  throws(() => Uint8Array.fromBase64("aGk=",
           { alphabet: "nope" }), TypeError, "from bad alphabet");
  throws(() => Uint8Array.fromBase64("aGk=",
           { lastChunkHandling: "nope" }), TypeError,
         "bad lastChunkHandling");
  throws(() => Uint8Array.fromBase64("aGk=", null), TypeError,
         "from null options");

  // strict: full padding + zero overflow bits
  eq(arr(Uint8Array.fromBase64("aGk=",
       { lastChunkHandling: "strict" })), [104, 105], "strict ok");
  eq(arr(Uint8Array.fromBase64("aGVsbG8=",
       { lastChunkHandling: "strict" })),
     [104, 101, 108, 108, 111], "strict hello");
  throws(() => Uint8Array.fromBase64("aGk",
           { lastChunkHandling: "strict" }), SyntaxError,
         "strict unpadded");
  throws(() => Uint8Array.fromBase64("aGl=",
           { lastChunkHandling: "strict" }), SyntaxError,
         "strict overflow bits 3-char");
  throws(() => Uint8Array.fromBase64("aB==",
           { lastChunkHandling: "strict" }), SyntaxError,
         "strict overflow bits 2-char");
  eq(arr(Uint8Array.fromBase64("aGl=")), [104, 105],
     "loose overflow bits ignored");

  // stop-before-partial: partial tail ignored, padded kept
  const sbp = { lastChunkHandling: "stop-before-partial" };
  eq(arr(Uint8Array.fromBase64("aGk", sbp)), [], "sbp partial");
  eq(arr(Uint8Array.fromBase64("aGk=", sbp)), [104, 105],
     "sbp padded");
  eq(arr(Uint8Array.fromBase64("aGVsbG8", sbp)),
     [104, 101, 108], "sbp hello tail");
  eq(arr(Uint8Array.fromBase64("ab=", sbp)), [], "sbp lone pad");
  throws(() => Uint8Array.fromBase64("a=", sbp), SyntaxError,
         "sbp pad after 1 char");

  // fromHex
  eq(arr(Uint8Array.fromHex("6869")), [104, 105], "fromHex");
  eq(arr(Uint8Array.fromHex("CaFe")), [202, 254], "fromHex case");
  eq(arr(Uint8Array.fromHex("")), [], "fromHex empty");
  throws(() => Uint8Array.fromHex("abc"), SyntaxError, "hex odd");
  throws(() => Uint8Array.fromHex("zz"), SyntaxError, "hex invalid");
  throws(() => Uint8Array.fromHex("68 69"), SyntaxError,
         "hex whitespace");
  throws(() => Uint8Array.fromHex(6869), TypeError, "hex number");

  // setFromBase64: read/written, capacity at chunk boundary
  const t8 = new Uint8Array(8).fill(7);
  eq(t8.setFromBase64("aGk="), { read: 4, written: 2 },
     "setFromBase64 result");
  eq(arr(t8), [104, 105, 7, 7, 7, 7, 7, 7], "setFromBase64 bytes");
  const t3 = new Uint8Array(3);
  eq(t3.setFromBase64("aGVsbG8="), { read: 4, written: 3 },
     "setFromBase64 capacity 3");
  eq(arr(t3), [104, 101, 108], "capacity 3 bytes");
  const t4 = new Uint8Array(4);
  eq(t4.setFromBase64("aGVsbG8="), { read: 4, written: 3 },
     "setFromBase64 capacity 4 stops before partial");
  const t5 = new Uint8Array(5);
  eq(t5.setFromBase64("aGVsbG8="), { read: 8, written: 5 },
     "setFromBase64 exact fit");
  const t1 = new Uint8Array(1);
  eq(t1.setFromBase64("aGk="), { read: 0, written: 0 },
     "setFromBase64 capacity 1");
  const t2 = new Uint8Array(2);
  eq(t2.setFromBase64("aGk="), { read: 4, written: 2 },
     "setFromBase64 capacity 2");
  eq(new Uint8Array(0).setFromBase64("!!!"),
     { read: 0, written: 0 }, "setFromBase64 zero capacity");
  const sub = new Uint8Array([9, 9, 9, 9]);
  eq(sub.subarray(1, 3).setFromBase64("aGk="),
     { read: 4, written: 2 }, "setFromBase64 subarray result");
  eq(arr(sub), [9, 104, 105, 9], "setFromBase64 subarray offset");
  // bytes before an error are written, then it throws
  const terr = new Uint8Array(8);
  throws(() => terr.setFromBase64("aGVs!"), SyntaxError,
         "setFromBase64 invalid tail");
  eq(arr(terr), [104, 101, 108, 0, 0, 0, 0, 0],
     "setFromBase64 partial write on error");
  throws(() => new Uint8Array(4).setFromBase64(42), TypeError,
         "setFromBase64 number");
  throws(() => Uint8Array.prototype.setFromBase64.call(
           new Uint8ClampedArray(4), "aGk="), TypeError,
         "clamped receiver");

  // setFromHex: capacity, excess ignored, odd still fails
  const h8 = new Uint8Array(8).fill(7);
  eq(h8.setFromHex("cafebabe"), { read: 8, written: 4 },
     "setFromHex result");
  eq(arr(h8), [202, 254, 186, 190, 7, 7, 7, 7], "setFromHex bytes");
  const h2 = new Uint8Array(2);
  eq(h2.setFromHex("aabbzz"), { read: 4, written: 2 },
     "setFromHex excess invalid ignored");
  eq(arr(h2), [170, 187], "setFromHex capacity bytes");
  const hodd = new Uint8Array(2).fill(7);
  throws(() => hodd.setFromHex("aabbz"), SyntaxError,
         "setFromHex odd excess");
  eq(arr(hodd), [7, 7], "setFromHex odd writes nothing");
  const herr = new Uint8Array(4);
  throws(() => herr.setFromHex("aazz"), SyntaxError,
         "setFromHex invalid pair");
  eq(arr(herr), [170, 0, 0, 0], "setFromHex partial write");
  eq(new Uint8Array(0).setFromHex("zz"), { read: 0, written: 0 },
     "setFromHex zero capacity");
  throws(() => new Uint8Array(0).setFromHex("z"), SyntaxError,
         "setFromHex zero capacity odd");
  throws(() => new Uint8Array(4).setFromHex(null), TypeError,
         "setFromHex null");

  // detached / shrunk resizable: TypeError, options first
  const dbuf = new ArrayBuffer(4);
  const dview = new Uint8Array(dbuf);
  dbuf.transfer();
  throws(() => dview.toBase64(), TypeError, "detached toBase64");
  throws(() => dview.toHex(), TypeError, "detached toHex");
  throws(() => dview.setFromBase64("aGk="), TypeError,
         "detached setFromBase64");
  throws(() => dview.setFromHex("aabb"), TypeError,
         "detached setFromHex");
  const rbuf = new ArrayBuffer(4, { maxByteLength: 8 });
  // fixed-length view: shrunk out of bounds (a tracking
  // view would just follow the buffer to length 2)
  const rview = new Uint8Array(rbuf, 0, 4);
  rbuf.resize(2);
  throws(() => rview.toHex(), TypeError, "shrunk toHex");
  throws(() => rview.setFromHex("aabb"), TypeError,
         "shrunk setFromHex");
  const gview = new Uint8Array([104, 105]);
  let getterRan = false;
  throws(() => gview.toBase64({
    get alphabet() { getterRan = true; return "nope"; },
  }), TypeError, "alphabet getter validated");
  eq(getterRan, true, "alphabet getter ran");

  // roundtrip every byte value
  const all = new Uint8Array(256);
  for (let i = 0; i < 256; i++) all[i] = i;
  eq(arr(Uint8Array.fromBase64(all.toBase64())), arr(all),
     "base64 roundtrip 256");
  eq(arr(Uint8Array.fromBase64(
       all.toBase64({ alphabet: "base64url",
                      omitPadding: true }),
       { alphabet: "base64url" })), arr(all),
     "base64url roundtrip 256");
  eq(arr(Uint8Array.fromHex(all.toHex())), arr(all),
     "hex roundtrip 256");

  console.log("106 ok");
}
