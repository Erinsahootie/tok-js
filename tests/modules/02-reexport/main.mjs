import { v, setV, baseDefault, baseNs, five } from "./mid.mjs";
console.log(v, baseDefault, baseNs.v, five);
setV(42);
console.log(v, baseNs.v);
