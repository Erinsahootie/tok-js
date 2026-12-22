// Builtin functions as prototypes (mozilla.org blocker):
// Object.create(RegExp) used to throw "Object prototype may
// only be an Object or null".
console.log(Object.getPrototypeOf(Object.create(RegExp)) === RegExp);
console.log(Object.create(Array).from([1, 2]).join(","));
console.log(Object.create(Array).name);
console.log(Object.create(Array).__proto__ === Array);
const o = {};
Object.setPrototypeOf(o, RegExp);
console.log(Object.getPrototypeOf(o) === RegExp);
console.log(Object.getPrototypeOf(RegExp) === Function.prototype);
console.log(Reflect.getPrototypeOf(Object.create(Array)) === Array);
console.log("from" in Object.create(Array));
const p = {};
p.__proto__ = Array;
console.log(Object.getPrototypeOf(p) === Array, p.from([3]).join(","));
