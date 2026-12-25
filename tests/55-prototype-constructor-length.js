// prototype.constructor + builtin function length (Test262
// built-ins/*/prototype/constructor and built-ins/*/*/length).
// Every builtin prototype's own "constructor" is the constructor
// itself, writable + non-enumerable + configurable; builtin
// function lengths are spec arity (audited vs Node for
// Array/String/Object/Math/Number/Promise/Map/Set/RegExp/
// Function prototype+statics, plus Date/Reflect/JSON/globals).
let ctors = [Array, Object, String, Number, Boolean, Symbol,
             Function, RegExp, Error, TypeError, RangeError,
             ReferenceError, SyntaxError, EvalError, URIError,
             AggregateError, Map, Set, WeakMap, WeakSet, Promise,
             BigInt, Date, WeakRef, FinalizationRegistry];
for (let C of ctors) {
  let d = Object.getOwnPropertyDescriptor(C.prototype, "constructor");
  console.log("ctor", C.name, C.prototype.constructor === C,
              d.value === C, d.writable, d.enumerable,
              d.configurable, C.length);
}
// instances resolve .constructor through the prototype
console.log("inst", [].constructor === Array,
            ({}).constructor === Object,
            "x".constructor === String,
            (1).constructor === Number,
            true.constructor === Boolean,
            Symbol().constructor === Symbol,
            (1n).constructor === BigInt,
            /x/.constructor === RegExp,
            new Map().constructor === Map,
            new Set().constructor === Set,
            new Date(0).constructor === Date,
            new Error().constructor === Error,
            Promise.resolve().constructor === Promise);
// non-enumerable: no constructor in own enumerable keys / for-in
console.log("enum", Object.keys(Array.prototype).join(","),
            Object.keys(Object.prototype).join(","),
            Object.keys(String.prototype).join(","));
let seen = [];
for (let k in [1, 2]) seen.push(k);
console.log("forin", seen.join(","));
// writable + configurable: replace, then restore
let saved = Boolean.prototype.constructor;
Boolean.prototype.constructor = 42;
console.log("writable", Boolean.prototype.constructor);
Boolean.prototype.constructor = saved;
console.log("restored", Boolean.prototype.constructor === Boolean,
            delete Boolean.prototype.constructor,
            Boolean.prototype.constructor.name);
Object.defineProperty(Boolean.prototype, "constructor", {
  value: Boolean, writable: true, enumerable: false,
  configurable: true
});
console.log("redefined", true.constructor === Boolean);
// plain-array species still plain Array
console.log("species", [1, 2].map(x => x).constructor === Array,
            [1, 2].filter(x => true).constructor === Array,
            [1, 2].slice().constructor === Array,
            [1].concat([2]).constructor === Array);
// length + name, grouped by area; label first so a diff names it
function lens(label, pairs) {
  for (let [name, f] of pairs)
    console.log("len", label + "." + name, f.length, f.name);
}
lens("Array", [["Array", Array], ["isArray", Array.isArray],
               ["from", Array.from], ["fromAsync", Array.fromAsync]]);
lens("Array.prototype", [
  ["at", [].at], ["concat", [].concat], ["every", [].every],
  ["fill", [].fill], ["filter", [].filter], ["find", [].find],
  ["findIndex", [].findIndex], ["findLast", [].findLast],
  ["findLastIndex", [].findLastIndex], ["flat", [].flat],
  ["flatMap", [].flatMap], ["forEach", [].forEach],
  ["includes", [].includes], ["indexOf", [].indexOf],
  ["join", [].join], ["keys", [].keys],
  ["lastIndexOf", [].lastIndexOf], ["map", [].map],
  ["pop", [].pop], ["push", [].push], ["reduce", [].reduce],
  ["reduceRight", [].reduceRight], ["reverse", [].reverse],
  ["shift", [].shift], ["slice", [].slice], ["some", [].some],
  ["sort", [].sort], ["splice", [].splice],
  ["toReversed", [].toReversed], ["toSorted", [].toSorted],
  ["toSpliced", [].toSpliced], ["toString", [].toString],
  ["unshift", [].unshift], ["values", [].values],
  ["entries", [].entries], ["with", [].with]]);
lens("Object", [
  ["Object", Object], ["assign", Object.assign],
  ["create", Object.create],
  ["defineProperties", Object.defineProperties],
  ["defineProperty", Object.defineProperty],
  ["entries", Object.entries], ["freeze", Object.freeze],
  ["fromEntries", Object.fromEntries],
  ["getOwnPropertyDescriptor", Object.getOwnPropertyDescriptor],
  ["getOwnPropertyDescriptors", Object.getOwnPropertyDescriptors],
  ["getOwnPropertyNames", Object.getOwnPropertyNames],
  ["getOwnPropertySymbols", Object.getOwnPropertySymbols],
  ["getPrototypeOf", Object.getPrototypeOf],
  ["groupBy", Object.groupBy], ["hasOwn", Object.hasOwn],
  ["is", Object.is], ["isExtensible", Object.isExtensible],
  ["isFrozen", Object.isFrozen], ["isSealed", Object.isSealed],
  ["keys", Object.keys],
  ["preventExtensions", Object.preventExtensions],
  ["seal", Object.seal], ["setPrototypeOf", Object.setPrototypeOf],
  ["values", Object.values]]);
lens("Object.prototype", [
  ["hasOwnProperty", ({}).hasOwnProperty],
  ["propertyIsEnumerable", ({}).propertyIsEnumerable],
  ["toString", ({}).toString], ["valueOf", ({}).valueOf]]);
lens("String", [["String", String],
                ["fromCharCode", String.fromCharCode],
                ["fromCodePoint", String.fromCodePoint],
                ["raw", String.raw]]);
lens("String.prototype", [
  ["at", "".at], ["charAt", "".charAt],
  ["charCodeAt", "".charCodeAt], ["codePointAt", "".codePointAt],
  ["concat", "".concat], ["endsWith", "".endsWith],
  ["includes", "".includes], ["indexOf", "".indexOf],
  ["isWellFormed", "".isWellFormed],
  ["lastIndexOf", "".lastIndexOf], ["match", "".match],
  ["matchAll", "".matchAll], ["normalize", "".normalize],
  ["padEnd", "".padEnd], ["padStart", "".padStart],
  ["repeat", "".repeat], ["replace", "".replace],
  ["replaceAll", "".replaceAll], ["search", "".search],
  ["slice", "".slice], ["split", "".split],
  ["startsWith", "".startsWith], ["substr", "".substr],
  ["substring", "".substring], ["toLowerCase", "".toLowerCase],
  ["toString", "".toString], ["toUpperCase", "".toUpperCase],
  ["toWellFormed", "".toWellFormed], ["trim", "".trim],
  ["trimEnd", "".trimEnd], ["trimStart", "".trimStart],
  ["valueOf", "".valueOf]]);
lens("Math", [
  ["abs", Math.abs], ["acos", Math.acos], ["acosh", Math.acosh],
  ["asin", Math.asin], ["asinh", Math.asinh], ["atan", Math.atan],
  ["atan2", Math.atan2], ["atanh", Math.atanh],
  ["cbrt", Math.cbrt], ["ceil", Math.ceil], ["clz32", Math.clz32],
  ["cos", Math.cos], ["cosh", Math.cosh], ["exp", Math.exp],
  ["expm1", Math.expm1], ["floor", Math.floor],
  ["fround", Math.fround], ["hypot", Math.hypot],
  ["imul", Math.imul], ["log", Math.log], ["log10", Math.log10],
  ["log1p", Math.log1p], ["log2", Math.log2], ["max", Math.max],
  ["min", Math.min], ["pow", Math.pow], ["random", Math.random],
  ["round", Math.round], ["sign", Math.sign], ["sin", Math.sin],
  ["sinh", Math.sinh], ["sqrt", Math.sqrt], ["tan", Math.tan],
  ["tanh", Math.tanh], ["trunc", Math.trunc]]);
lens("Number", [
  ["Number", Number], ["isFinite", Number.isFinite],
  ["isInteger", Number.isInteger], ["isNaN", Number.isNaN],
  ["isSafeInteger", Number.isSafeInteger],
  ["parseFloat", Number.parseFloat],
  ["parseInt", Number.parseInt],
  ["prototype.toString", Number.prototype.toString],
  ["prototype.valueOf", Number.prototype.valueOf]]);
lens("Function", [
  ["Function", Function], ["prototype.apply", Function.prototype.apply],
  ["prototype.bind", Function.prototype.bind],
  ["prototype.call", Function.prototype.call],
  ["prototype.toString", Function.prototype.toString]]);
lens("Promise", [
  ["Promise", Promise], ["all", Promise.all],
  ["allSettled", Promise.allSettled], ["any", Promise.any],
  ["race", Promise.race], ["reject", Promise.reject],
  ["resolve", Promise.resolve], ["try", Promise.try],
  ["withResolvers", Promise.withResolvers],
  ["prototype.catch", Promise.prototype.catch],
  ["prototype.finally", Promise.prototype.finally],
  ["prototype.then", Promise.prototype.then]]);
lens("Map", [
  ["Map", Map], ["groupBy", Map.groupBy],
  ["prototype.clear", Map.prototype.clear],
  ["prototype.delete", Map.prototype.delete],
  ["prototype.entries", Map.prototype.entries],
  ["prototype.forEach", Map.prototype.forEach],
  ["prototype.get", Map.prototype.get],
  ["prototype.has", Map.prototype.has],
  ["prototype.keys", Map.prototype.keys],
  ["prototype.set", Map.prototype.set],
  ["prototype.values", Map.prototype.values]]);
lens("Set", [
  ["Set", Set], ["prototype.add", Set.prototype.add],
  ["prototype.clear", Set.prototype.clear],
  ["prototype.delete", Set.prototype.delete],
  ["prototype.difference", Set.prototype.difference],
  ["prototype.entries", Set.prototype.entries],
  ["prototype.forEach", Set.prototype.forEach],
  ["prototype.has", Set.prototype.has],
  ["prototype.intersection", Set.prototype.intersection],
  ["prototype.isDisjointFrom", Set.prototype.isDisjointFrom],
  ["prototype.isSubsetOf", Set.prototype.isSubsetOf],
  ["prototype.isSupersetOf", Set.prototype.isSupersetOf],
  ["prototype.keys", Set.prototype.keys],
  ["prototype.symmetricDifference",
   Set.prototype.symmetricDifference],
  ["prototype.union", Set.prototype.union],
  ["prototype.values", Set.prototype.values]]);
lens("RegExp", [
  ["RegExp", RegExp], ["escape", RegExp.escape],
  ["prototype.exec", RegExp.prototype.exec],
  ["prototype.test", RegExp.prototype.test],
  ["prototype.toString", RegExp.prototype.toString]]);
lens("misc", [
  ["Boolean", Boolean], ["Symbol", Symbol],
  ["Symbol.for", Symbol.for], ["Symbol.keyFor", Symbol.keyFor],
  ["BigInt", BigInt], ["BigInt.asIntN", BigInt.asIntN],
  ["BigInt.asUintN", BigInt.asUintN],
  ["Error", Error], ["Error.captureStackTrace",
   Error.captureStackTrace], ["Error.isError", Error.isError],
  ["Proxy", Proxy], ["Proxy.revocable", Proxy.revocable],
  ["JSON.parse", JSON.parse], ["JSON.stringify", JSON.stringify],
  ["Date", Date], ["Date.now", Date.now],
  ["Date.parse", Date.parse], ["Date.UTC", Date.UTC],
  ["Date.prototype.setDate", Date.prototype.setDate],
  ["Date.prototype.setFullYear", Date.prototype.setFullYear],
  ["Date.prototype.setHours", Date.prototype.setHours],
  ["Date.prototype.setMilliseconds",
   Date.prototype.setMilliseconds],
  ["Date.prototype.setMinutes", Date.prototype.setMinutes],
  ["Date.prototype.setMonth", Date.prototype.setMonth],
  ["Date.prototype.setSeconds", Date.prototype.setSeconds],
  ["Date.prototype.setTime", Date.prototype.setTime],
  ["Date.prototype.toJSON", Date.prototype.toJSON],
  ["Reflect.apply", Reflect.apply],
  ["Reflect.construct", Reflect.construct],
  ["Reflect.defineProperty", Reflect.defineProperty],
  ["Reflect.deleteProperty", Reflect.deleteProperty],
  ["Reflect.get", Reflect.get],
  ["Reflect.getOwnPropertyDescriptor",
   Reflect.getOwnPropertyDescriptor],
  ["Reflect.getPrototypeOf", Reflect.getPrototypeOf],
  ["Reflect.has", Reflect.has],
  ["Reflect.isExtensible", Reflect.isExtensible],
  ["Reflect.ownKeys", Reflect.ownKeys],
  ["Reflect.preventExtensions", Reflect.preventExtensions],
  ["Reflect.set", Reflect.set],
  ["Reflect.setPrototypeOf", Reflect.setPrototypeOf],
  ["parseInt", parseInt], ["parseFloat", parseFloat],
  ["isNaN", isNaN], ["isFinite", isFinite],
  ["encodeURI", encodeURI],
  ["encodeURIComponent", encodeURIComponent],
  ["decodeURI", decodeURI],
  ["decodeURIComponent", decodeURIComponent],
  ["eval", eval], ["queueMicrotask", queueMicrotask]]);
// length/name descriptors: non-writable, non-enumerable,
// configurable
for (let f of [[].map, Array, Math.max, Object.keys,
               Number.prototype.toString]) {
  let dl = Object.getOwnPropertyDescriptor(f, "length");
  let dn = Object.getOwnPropertyDescriptor(f, "name");
  console.log("desc", f.name, dl.value, dl.writable,
              dl.enumerable, dl.configurable, dn.value,
              dn.writable, dn.enumerable, dn.configurable);
}
// shared implementations, distinct identities where spec says so
console.log("identity",
            Object.keys === Array.prototype.keys,
            Object.values === Array.prototype.values,
            Object.entries === Array.prototype.entries,
            Number.prototype.toString === Object.prototype.toString,
            Number.prototype.toString === Array.prototype.toString,
            Set.prototype.keys === Set.prototype.values,
            Set.prototype.keys.name);
// ...and the split builtins still behave
console.log("behave", Object.keys({ a: 1, b: 2 }).join(","),
            Object.values({ a: 1, b: 2 }).join(","),
            JSON.stringify(Object.entries({ a: 1 })),
            (255).toString(16), (10).toString(2),
            [...new Set([1, 2]).keys()].join(","),
            [...[].keys()], [...[9].values()],
            JSON.stringify([...[9].entries()]));
