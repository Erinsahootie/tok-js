import * as ns from "./mid.mjs";
console.log("keys", Object.keys(ns).join(","));
console.log("shared", ns.shared, ns.onlyA, ns.onlyB);
