// module top-level using / await using, disposed at module end
function r(n) { return { [Symbol.dispose]() { console.log("d", n); } }; }
using a = r("mod-a");
await using b = { async [Symbol.asyncDispose]() { console.log("ad mod-b"); } };
export const value = 42;
console.log("modbody", value);
