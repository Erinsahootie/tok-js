// Round 118: generic String receivers, primitive brand checks
// (toString/valueOf identity split), incompatible-receiver
// wording for Map/Set/Weak/RegExp/Promise.
const SP = String.prototype, NP = Number.prototype,
      BP = Boolean.prototype, AP = Array.prototype;
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
for (const m of ["at","concat","includes","indexOf","lastIndexOf",
  "slice","charAt","charCodeAt","codePointAt","substring","substr",
  "startsWith","endsWith","padStart","padEnd","repeat","replace",
  "replaceAll","split","trim","trimStart","trimEnd","toLowerCase",
  "toUpperCase","normalize","match","matchAll","search",
  "isWellFormed","toWellFormed","localeCompare"])
  t("SP." + m + " null", () => SP[m].call(null, "a"));
t("SP trimLeft null", () => SP.trimLeft.call(undefined));
t("SP iterator null", () => SP[Symbol.iterator].call(null));
t("SP iterator 123", () => [...SP[Symbol.iterator].call(123)]);
t("SP iterator obj", () =>
  [...SP[Symbol.iterator].call({ toString: () => "ab" })]);
t("SP iterator symbol", () => SP[Symbol.iterator].call(Symbol("x")));
t("SP slice 123", () => SP.slice.call(123, 1));
t("SP indexOf 123", () => SP.indexOf.call(123, "2"));
t("SP concat 123", () => SP.concat.call(123, "!"));
t("SP at true", () => SP.at.call(true, 1));
t("SP includes bigint", () => SP.includes.call(123n, "2"));
t("SP slice symbol", () => SP.slice.call(Symbol("x"), 1));
t("SP slice obj", () => SP.slice.call({ toString: () => "hello" }, 1));
t("SP toString 123", () => SP.toString.call(123));
t("SP valueOf 123", () => SP.valueOf.call(123));
t("SP toString null", () => SP.toString.call(null));
t("SP toString wrapper", () => SP.toString.call(new String("hi")));
t("SP valueOf wrapper", () => SP.valueOf.call(new String("hi")));
t("NP toString str", () => NP.toString.call("5"));
t("NP valueOf str", () => NP.valueOf.call("5"));
t("NP toString wrapper radix", () => new Number(255).toString(16));
t("NP valueOf wrapper", () => NP.valueOf.call(new Number(7)));
t("NP toString radix bad", () => (255).toString(1));
t("BP toString num", () => BP.toString.call(1));
t("BP valueOf num", () => BP.valueOf.call(1));
t("BP toString wrapper", () => BP.toString.call(new Boolean(false)));
t("BP valueOf wrapper", () => BP.valueOf.call(new Boolean(true)));
t("valueOf identities", () => [
  Object.prototype.valueOf === SP.valueOf,
  SP.valueOf === NP.valueOf, NP.valueOf === BP.valueOf,
  BP.valueOf === Object.prototype.valueOf,
  SP.valueOf.name, SP.valueOf.length]);
t("toString identities", () => [
  Object.prototype.toString === SP.toString,
  SP.toString === NP.toString, NP.toString === BP.toString,
  Function.prototype.toString === Object.prototype.toString,
  AP.toString === SP.toString]);
t("Fn toString nonfn", () => Function.prototype.toString.call({}));
t("Fn toString num", () => Function.prototype.toString.call(5));
t("Fn toString builtin name", () =>
  Function.prototype.toString.call(AP.slice).slice(0, 22));
t("BigInt toString str", () => BigInt.prototype.toString.call("5"));
t("Symbol toString str", () => Symbol.prototype.toString.call("5"));
t("Symbol valueOf str", () => Symbol.prototype.valueOf.call("5"));
for (const m of ["get","has","delete","clear","forEach","keys",
                 "values","entries","set"])
  t("Map." + m + " obj", () => Map.prototype[m].call({}, "k", "v"));
for (const m of ["has","delete","clear","forEach","keys","values",
                 "entries","add"])
  t("Set." + m + " obj", () => Set.prototype[m].call({}, "k"));
t("WeakMap get obj", () => WeakMap.prototype.get.call({}, {}));
t("WeakMap set obj", () => WeakMap.prototype.set.call({}, {}, 1));
t("WeakSet has obj", () => WeakSet.prototype.has.call({}, {}));
t("WeakSet add obj", () => WeakSet.prototype.add.call({}, {}));
t("Map/Set/Weak identities", () => [
  Map.prototype.keys === Set.prototype.keys,
  Set.prototype.keys === Set.prototype.values,
  AP.keys === Map.prototype.keys,
  AP.values === Set.prototype.values,
  AP.entries === Map.prototype.entries,
  AP.forEach === Map.prototype.forEach,
  Map.prototype.forEach === Set.prototype.forEach,
  Map.prototype.has === Set.prototype.has,
  Map.prototype.delete === Set.prototype.delete,
  Map.prototype.clear === Set.prototype.clear,
  WeakMap.prototype.get === Map.prototype.get,
  WeakMap.prototype.set === Map.prototype.set,
  WeakSet.prototype.add === Set.prototype.add,
  Map.prototype[Symbol.iterator] === Map.prototype.entries,
  Set.prototype[Symbol.iterator] === Set.prototype.values,
  AP[Symbol.iterator] === AP.values,
  Map.prototype.keys.name, Map.prototype.forEach.length,
  WeakMap.prototype.get.length, WeakMap.prototype.set.length]);
t("Map keys array", () => Map.prototype.keys.call([]));
t("AP keys map", () => [...AP.keys.call(new Map([[1, 2]]))]);
t("Map get null", () => Map.prototype.get.call(null, "k"));
t("Map get array", () => Map.prototype.get.call([], "k"));
t("Map get num", () => Map.prototype.get.call(5, "k"));
t("Map get string", () => Map.prototype.get.call("x", "k"));
t("Map get set", () => Map.prototype.get.call(new Set(), "k"));
t("Set has map", () => Set.prototype.has.call(new Map(), "k"));
t("Map size obj", () =>
  Object.getOwnPropertyDescriptor(Map.prototype, "size").get.call({}));
t("RegExp exec obj", () => RegExp.prototype.exec.call({}, "x"));
t("RegExp test obj", () => RegExp.prototype.test.call({}, "x"));
t("RegExp toString obj", () => RegExp.prototype.toString.call({}));
t("Promise then obj", () => Promise.prototype.then.call({}));
t("Promise catch obj", () => Promise.prototype.catch.call({}));
t("Promise finally obj", () => Promise.prototype.finally.call({}));
t("Date getTime obj", () => Date.prototype.getTime.call({}));
