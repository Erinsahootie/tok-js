// assert failure messages (Node shape): strict/deep diffs
// with + actual - expected, sorted keys, same-structure and
// reference-equal headers, match/throws/ifError wording,
// AssertionError props, loose deepEqual, assert/strict.
// Honest limit: assert.ok() without a message cannot show
// the caller's source expression (no source locations in
// stack frames), so it shows assert.ok(<value>).
const assert = require("assert");
function t(name, fn) {
  try { fn(); console.log(name, "NOERR"); }
  catch (e) {
    console.log("===", name);
    console.log(e.message);
    console.log("props", e.name, e.code, e.operator,
                e.generatedMessage);
  }
}
t("okMsg", () => assert.ok(false, "custom msg"));
t("okNoArg", () => assert.ok());
t("okErrMsg", () => assert.ok(false, new Error("custom err")));
t("strict", () => assert.strictEqual(1, 2));
t("strictStr", () => assert.strictEqual("a", "b"));
t("strictLongStr", () => assert.strictEqual("hello world",
                                           "hello wurld"));
t("strictNumStr", () => assert.strictEqual(1, "1"));
t("strictNullUndef", () => assert.strictEqual(null, undefined));
t("strictNegZero", () => assert.strictEqual(0, -0));
t("strictObjSame", () => assert.strictEqual({ x: 1 }, { x: 1 }));
t("strictObjDiff", () => assert.strictEqual({ x: 1 }, { x: 2 }));
t("strictArrSame", () => assert.strictEqual([1, 2], [1, 2]));
t("strictMsg", () => assert.strictEqual(1, 2, "mine"));
t("notStrict", () => assert.notStrictEqual(1, 1));
t("notStrictMsg", () => assert.notStrictEqual(1, 1, "mine"));
t("equal", () => assert.equal(1, 2));
t("equalLoosePass", () => assert.equal(1, "1"));
t("notEqual", () => assert.notEqual(1, 1));
t("deepObj", () => assert.deepStrictEqual({ a: 1, b: 2 },
                                           { a: 1, b: 3 }));
t("deepKeyOrder", () => assert.deepStrictEqual({ z: 1, a: 2 },
                                                { z: 1, a: 3 }));
t("deepArr", () => assert.deepStrictEqual([1, 2, 3], [1, 9, 3]));
t("deepNested", () => assert.deepStrictEqual(
  { a: { b: 1, c: 2 } }, { a: { b: 1, c: 3 } }));
t("deepNestedEqual", () => assert.deepStrictEqual(
  { a: { x: 1, y: 2 }, b: 1 }, { a: { x: 1, y: 2 }, b: 2 }));
t("deepExtra", () => assert.deepStrictEqual({ a: 1, b: 2, c: 3 },
                                             { a: 1, c: 3 }));
t("deepMissing", () => assert.deepStrictEqual({ a: 1, c: 3 },
                                               { a: 1, b: 2, c: 3 }));
t("deepType", () => assert.deepStrictEqual({ a: 1 }, { a: "1" }));
t("deepPrim", () => assert.deepStrictEqual(1, 2));
t("deepNull", () => assert.deepStrictEqual(null, {}));
t("deepObjArr", () => assert.deepStrictEqual({ 0: 1 }, [1]));
t("deepMap", () => assert.deepStrictEqual(new Map([[1, 2]]),
                                           new Map([[1, 3]])));
t("deepSet", () => assert.deepStrictEqual(new Set([1, 2]),
                                           new Set([1, 3])));
t("deepDate", () => assert.deepStrictEqual(new Date(0),
                                            new Date(1)));
t("deepRegExp", () => assert.deepStrictEqual(/a/g, /a/i));
t("deepTyped", () => assert.deepStrictEqual(
  new Uint8Array([1, 2]), new Uint8Array([1, 3])));
t("deepBuffer", () => assert.deepStrictEqual(Buffer.from("ab"),
                                              Buffer.from("ac")));
t("deepError", () => assert.deepStrictEqual(new Error("a"),
                                             new Error("b")));
t("deepGetter", () => assert.deepStrictEqual(
  { get a() { return 1; } }, { a: 2 }));
t("deepSymKey", () => {
  const s = Symbol("s");
  assert.deepStrictEqual({ [s]: 1 }, { [s]: 2 });
});
t("deepProto", () => {
  class A {}
  assert.deepStrictEqual(new A(), {});
});
t("deepCirc", () => {
  const a = { x: 1 }; a.self = a;
  const b = { x: 2 }; b.self = b;
  assert.deepStrictEqual(a, b);
});
t("deepCircEqualPass", () => {
  const a = { x: 1 }; a.self = a;
  const b = { x: 1 }; b.self = b;
  assert.deepStrictEqual(a, b);
});
t("deepWeakMap", () => assert.deepStrictEqual(new WeakMap(),
                                               new WeakMap()));
t("deepMsg", () => assert.deepStrictEqual({ a: 1 }, { a: 2 },
                                           "mine"));
t("deepLoosePass", () => assert.deepEqual({ a: 1 }, { a: "1" }));
t("notDeep", () => assert.notDeepStrictEqual({ a: 1 }, { a: 1 }));
t("notDeepPrim", () => assert.notDeepStrictEqual(1, 1));
t("match", () => assert.match("abc", /z/));
t("doesNotMatch", () => assert.doesNotMatch("abc", /b/));
t("matchType", () => assert.match(123, /1/));
t("matchMsg", () => assert.match("abc", /z/, "mine"));
t("throwsMissing", () => assert.throws(() => {}));
t("throwsMissingNamed", () => assert.throws(() => {}, TypeError));
t("throwsMissingMsg", () => assert.throws(() => {}, TypeError,
                                           "mine"));
t("throwsWrongCtor", () => assert.throws(
  () => { throw new RangeError("r"); }, TypeError));
t("throwsRegex", () => assert.throws(
  () => { throw new Error("foo"); }, /bar/));
t("throwsObj", () => assert.throws(
  () => { throw Object.assign(new Error("x"), { code: "A" }); },
  { code: "B" }));
t("throwsFn", () => assert.throws(
  () => { throw new Error("x"); }, () => false));
t("throwsPass", () => assert.throws(
  () => { throw new TypeError("x"); }, TypeError));
t("doesNotThrow", () => assert.doesNotThrow(
  () => { throw new Error("boom"); }));
t("doesNotThrowOther", () => assert.doesNotThrow(
  () => { throw new TypeError("t"); }, RangeError));
t("ifError", () => assert.ifError(new Error("bad")));
t("ifErrorVal", () => assert.ifError("x"));
t("ifErrorPass", () => assert.ifError(null));
t("fail", () => assert.fail());
t("failMsg", () => assert.fail("msg"));
const strict = require("assert/strict");
t("strictModuleEqual", () => strict.equal(1, "1"));
t("strictModuleDeep", () => strict.deepEqual({ a: 1 },
                                               { a: "1" }));
console.log("strictIsAssert", strict === assert,
            assert.strict === strict);
(async () => {
  try { await assert.rejects(async () => {}); }
  catch (e) { console.log("rejectsMissing", e.message, e.operator); }
  try {
    await assert.doesNotReject(async () => { throw new Error("x"); });
  } catch (e) { console.log("doesNotReject", e.message); }
  try {
    await assert.rejects(async () => { throw new RangeError("r"); },
                         TypeError);
  } catch (e) { console.log("rejectsWrongCtor", e.message); }
})();
