import { count, inc } from "./a.mjs";
console.log("b eval", count);
export function bump() { return inc(); }
export { count as bCount };
