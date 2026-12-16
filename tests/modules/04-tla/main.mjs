import { ready } from "./dep.mjs";
console.log("main start", ready);
const v = await Promise.resolve(42);
console.log("main awaited", v);
for await (const x of [1, 2]) console.log("for await", x);
console.log("main end");
