import { x } from "./dep.mjs";
console.log("this", this);
function plain() { return this; }
console.log("plain this", plain());
try { undeclaredThing = 5; console.log("undeclared assigned"); }
catch (e) { console.log("undeclared", e.name, e.message); }
try { x = 2; console.log("import assigned"); }
catch (e) { console.log("import assign", e.name, e.message); }
const arrow = () => this;
console.log("arrow this", arrow());
console.log("x still", x);
