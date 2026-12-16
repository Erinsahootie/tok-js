import { d } from "./dep.mjs";
console.log("main sync", d);
Promise.resolve().then(() => console.log("main microtask"));
