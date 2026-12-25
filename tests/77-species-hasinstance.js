// Test262 built-ins/*/Symbol.species, Function.prototype[Symbol.hasInstance]
function d(o,k){var x=Object.getOwnPropertyDescriptor(o,k);
  console.log(x?("e="+x.enumerable+" c="+x.configurable+" w="+x.writable+" get="+(x.get?x.get.name+"/"+x.get.length:undefined)+" set="+x.set+" v="+(typeof x.value)):"none");}
for (var C of [Array,Promise,Map,Set,ArrayBuffer,RegExp]) {
  console.log(C.name, C[Symbol.species]===C); d(C,Symbol.species);
}
for (var C of [String,Number,Boolean,Symbol,BigInt,WeakMap,WeakSet,Date,Error,Object,Function,DataView])
  console.log(C.name, C[Symbol.species]);
console.log("TA", Uint8Array[Symbol.species]===Uint8Array,
  Object.getOwnPropertyDescriptor(Uint8Array,Symbol.species));
function B(){}; Object.setPrototypeOf(B,Array);
console.log("sub", B[Symbol.species]===B);
console.log(Reflect.ownKeys(Array).map(String).join(","));
console.log(Reflect.ownKeys(Map).map(String).join(","));
var hi=Function.prototype[Symbol.hasInstance];
d(Function.prototype,Symbol.hasInstance);
console.log(hi.name, hi.length);
console.log(hi.call(Array,[]), hi.call(Array,{}), hi.call({},[]),
  hi.call(5,[]), hi.call(Array,5), hi.call(Array));
function F(){}; var f=new F();
console.log(f instanceof F, [] instanceof Array, {} instanceof Array,
  f instanceof Object, [] instanceof Object);
var Bound=Array.bind(null);
console.log([] instanceof Bound, hi.call(Bound,[]), hi.call(Bound,{}));
function G(){}; G.prototype=5;
try { console.log({} instanceof G); } catch(e){ console.log(e.name,e.message); }
try { console.log({} instanceof (()=>{})); } catch(e){ console.log(e.name,e.message); }
class MyErr extends Error {}
console.log(new MyErr() instanceof MyErr, new MyErr() instanceof Error);
console.log(new Map() instanceof Map, new Date() instanceof Date,
  /x/ instanceof RegExp, Promise.resolve() instanceof Promise);
