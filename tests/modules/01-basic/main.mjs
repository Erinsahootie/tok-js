import def, { count, inc as increment, name } from "./a.mjs";
import * as ns from "./a.mjs";
import { bump, bCount } from "./b.mjs";
import "./side.mjs";
console.log("main", def, count, name, ns.count, bCount, globalThis.__side);
console.log("inc", increment(), count, ns.count, bCount);
console.log("bump", bump(), count);
console.log("keys", Object.keys(ns).join(","));
console.log("tag", ns[Symbol.toStringTag], Object.getPrototypeOf(ns));
console.log("frozen", Object.isFrozen(ns));
console.log("sealed/extensible", Object.isSealed(ns), Object.isExtensible(ns));
try { ns.count = 5; console.log("ns assign ok", ns.count); }
catch (e) { console.log("ns assign", e.name); }
try { ns.brandNew = 1; console.log("ns add ok", ns.brandNew); }
catch (e) { console.log("ns add", e.name); }
try { delete ns.count; console.log("ns delete ok"); }
catch (e) { console.log("ns delete", e.name); }
