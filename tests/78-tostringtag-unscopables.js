// Test262 Symbol.toStringTag own/inherited + Array unscopables
function d(o,k){var x=Object.getOwnPropertyDescriptor(o,k);
  console.log(x?("v="+(typeof x.value==="object"?"object":x.value)+" w="+x.writable+" e="+x.enumerable+" c="+x.configurable+" get="+(x.get?x.get.name:undefined)):"none");}
console.log("Math"); d(Math,Symbol.toStringTag);
console.log("JSON"); d(JSON,Symbol.toStringTag);
for (var C of [Array,String,Number,Boolean,Date,RegExp,Error,Function,Object,Uint8Array,Float64Array]) {
  console.log(C.name+".prototype"); d(C.prototype,Symbol.toStringTag);
  console.log(Object.prototype.toString.call(C.prototype));
}
for (var C of [Map,Set,WeakMap,WeakSet,Promise,Symbol,BigInt,ArrayBuffer,DataView]) {
  console.log(C.name+".prototype"); d(C.prototype,Symbol.toStringTag);
}
console.log(Object.prototype.toString.call(Math),
  Object.prototype.toString.call(JSON),
  Object.prototype.toString.call([]),
  Object.prototype.toString.call("s"),
  Object.prototype.toString.call(5),
  Object.prototype.toString.call(true),
  Object.prototype.toString.call(new Uint8Array()),
  Object.prototype.toString.call(new Float16Array()));
console.log(Uint8Array.prototype[Symbol.toStringTag],
  new Uint8Array()[Symbol.toStringTag]);
var base=Object.getPrototypeOf(Uint8Array.prototype);
d(base,Symbol.toStringTag);
console.log("unscopables"); d(Array.prototype,Symbol.unscopables);
var u=Array.prototype[Symbol.unscopables];
console.log(JSON.stringify(u), Object.getPrototypeOf(u));
console.log(Object.getOwnPropertyDescriptor(u,"at"));
console.log(Reflect.ownKeys(Array.prototype).map(String).sort().join(","));
