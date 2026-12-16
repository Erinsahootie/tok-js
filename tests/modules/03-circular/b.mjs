import { aFn, aVal } from "./a.mjs";
console.log("b eval start", aFn());
export function bFn() { return "bFn+" + aFn(); }
export let bVal = "B";
console.log("b eval end");
