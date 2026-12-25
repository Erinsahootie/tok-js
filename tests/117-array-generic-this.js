// Round 117: Array.prototype methods are generic over any
// receiver (ToObject(this) first), and the Array/String
// methods that share a name are distinct function objects
// with their own semantics -- Array.prototype.slice.call on
// a string yields an Array of characters, while
// String.prototype.slice.call on an array-like stringifies.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
const AP = Array.prototype, SP = String.prototype;
// identity: same name, different functions
t("identity slice", () => AP.slice === SP.slice);
t("identity indexOf", () => AP.indexOf === SP.indexOf);
t("identity lastIndexOf", () => AP.lastIndexOf === SP.lastIndexOf);
t("identity includes", () => AP.includes === SP.includes);
t("identity concat", () => AP.concat === SP.concat);
t("identity at", () => AP.at === SP.at);
t("identity toString", () => AP.toString === SP.toString);
t("identity TA toString is Array toString",
  () => Object.getPrototypeOf(Uint8Array.prototype).toString ===
        AP.toString);
t("names and lengths", () => [
  AP.slice.name, AP.slice.length, SP.slice.name, SP.slice.length,
  AP.at.length, SP.at.length, AP.concat.length, SP.concat.length,
  AP.indexOf.length, SP.indexOf.length
]);
// generic Array methods on a string receiver
t("slice string", () => AP.slice.call("abc", 1));
t("slice arguments", () => function () {
  return AP.slice.call(arguments, 1);
}(1, 2, 3));
t("indexOf string", () => AP.indexOf.call("ba", "a"));
t("lastIndexOf string", () => AP.lastIndexOf.call("aba", "a"));
t("includes string", () => AP.includes.call("ba", "a"));
t("at string", () => AP.at.call("ba", -1));
t("concat string", () => AP.concat.call("ba", [9]));
t("join string", () => AP.join.call("ba", "-"));
t("forEach string", () => {
  const s = [];
  AP.forEach.call("ba", (x, i) => s.push(i + ":" + x));
  return s;
});
t("map string callback third arg", () => {
  let third;
  const out = AP.map.call("ba", function (x, i, o) {
    third = [typeof o, o instanceof String, o.valueOf()];
    return x + "!";
  });
  return [out, third];
});
t("filter string", () => AP.filter.call("ba", () => true));
t("find string", () => AP.find.call("ba", x => x === "a"));
t("findIndex string", () => AP.findIndex.call("ba", x => x === "a"));
t("findLast string", () => AP.findLast.call("aba", x => x === "a"));
t("every some string", () => [
  AP.every.call("ba", x => x !== undefined),
  AP.some.call("ba", x => x === "a")
]);
t("reduce string", () => AP.reduce.call("ba", (a, x) => a + x, ""));
t("reduceRight string",
  () => AP.reduceRight.call("ba", (a, x) => a + x, ""));
t("flat string", () => AP.flat.call("ba"));
t("flatMap string", () => AP.flatMap.call("ba", x => [x, x]));
t("keys string", () => [...AP.keys.call("ba")]);
t("values string", () => [...AP.values.call("ba")]);
t("entries string",
  () => [...AP.entries.call("ba")].map(e => e.join(":")));
t("toReversed string", () => AP.toReversed.call("ba"));
t("toSorted string", () => AP.toSorted.call("ba"));
t("toSpliced string", () => AP.toSpliced.call("ba", 1, 1, "x"));
t("with string", () => AP.with.call("ba", 0, "z"));
t("toLocaleString string", () => AP.toLocaleString.call("ba"));
// mutating methods on a string throw the String-object wording
t("push string", () => AP.push.call("ba", "c"));
t("pop string", () => AP.pop.call("ba"));
t("shift string", () => AP.shift.call("ba"));
t("unshift string", () => AP.unshift.call("ba", "z"));
t("reverse string", () => AP.reverse.call("ba"));
t("sort string", () => AP.sort.call("ba"));
t("fill string", () => AP.fill.call("ba", "x", 1));
t("splice string", () => AP.splice.call("ba", 1, 1, "x"));
t("copyWithin string", () => AP.copyWithin.call("ba", 0, 1));
// other primitive receivers are boxed, then length is absent
t("push number", () => AP.push.call(5, "x"));
t("slice number", () => AP.slice.call(5));
t("join number", () => AP.join.call(5, "-"));
t("forEach number no callback", () => {
  let n = 0;
  AP.forEach.call(5, () => n++);
  return n;
});
t("map boolean", () => AP.map.call(true, x => x));
t("indexOf bigint", () => AP.indexOf.call(5n, 5n));
// null/undefined receivers
t("slice null", () => AP.slice.call(null));
t("join undefined", () => AP.join.call(undefined));
t("forEach null", () => AP.forEach.call(null, () => {}));
t("concat undefined", () => AP.concat.call(undefined));
t("indexOf null", () => AP.indexOf.call(null, 1));
t("keys null", () => AP.keys.call(null));
t("push undefined", () => AP.push.call(undefined, 1));
t("toString null", () => AP.toString.call(null));
// Array.prototype.toString generic form
t("toString string", () => AP.toString.call("ba"));
t("toString number", () => AP.toString.call(5));
t("toString object with join",
  () => AP.toString.call({ join: () => "J" }));
t("toString plain object", () => AP.toString.call({}));
t("toString array-like", () =>
  AP.toString.call({ 0: "a", 1: "b", length: 2 }));
// concat Symbol.isConcatSpreadable, both directions
t("concat spreadable object", () => {
  const o = { 0: "x", 1: "y", length: 2,
              [Symbol.isConcatSpreadable]: true };
  return [1].concat(o, 3);
});
t("concat non-spreadable array", () => {
  const a = ["x", "y"];
  a[Symbol.isConcatSpreadable] = false;
  const out = [1].concat(a);
  return [out.length, out[1] === a];
});
t("concat spreadable string object", () => {
  const o = new String("ab");
  o[Symbol.isConcatSpreadable] = true;
  return [1].concat(o);
});
t("concat holes in spreadable", () => {
  const o = { 0: "x", length: 3,
              [Symbol.isConcatSpreadable]: true };
  const out = [].concat(o);
  return [out.length, 0 in out, 1 in out, out[0]];
});
// the String forms still stringify their receiver
t("string slice array receiver", () => SP.slice.call([1, 2, 3], 1));
t("string indexOf array receiver",
  () => SP.indexOf.call([10, 20], "0"));
t("extracted array slice on string", () => {
  const s = AP.slice;
  return s.call("abc", 1);
});
t("extracted string slice on string", () => {
  const s = SP.slice;
  return s.call("abc", 1);
});
// String exotic own properties (the wrapper behind the generic
// receiver): indices enumerable, length not, both read-only
t("string wrapper own keys", () => {
  const o = new String("ba"); o.x = 1;
  return [Object.keys(o), Object.getOwnPropertyNames(o),
          Reflect.ownKeys(o).map(String),
          o.hasOwnProperty("0"), o.hasOwnProperty("length"),
          o.propertyIsEnumerable("0"),
          o.propertyIsEnumerable("length")];
});
t("string wrapper descriptors", () => {
  const o = new String("ba");
  return [Object.getOwnPropertyDescriptor(o, "0"),
          Object.getOwnPropertyDescriptor(o, "length")];
});
t("string wrapper spread assign", () => [
  { ...new String("ab") }, Object.assign({}, new String("ab"))]);
t("string wrapper delete index", () => {
  const o = new String("ba");
  return [delete o[0], delete o.length, o[0], o.length];
});
