import { bFn, bVal } from "./b.mjs";
console.log("a eval start");
export function aFn() { return "aFn"; }
export let aVal = "A";
console.log("a eval", bFn(), bVal);
