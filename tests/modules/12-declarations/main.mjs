import Def, { Klass, af, gen, p, r, vv, live, bumpLive, "strange name" as strange } from "./dep.mjs";
console.log(new Klass().hi(), new Def().who(), p, r, vv, strange);
console.log([...gen()].join(","));
console.log("af", await af());
function readLive() { return live; }
const arrowLive = () => live;
bumpLive();
console.log("nested live", readLive(), arrowLive());
try { (function() { live = 5; })(); console.log("nested assign ok"); }
catch (e) { console.log("nested assign", e.name, e.message); }
{ let live = 99; console.log("shadow block", live); }
console.log("shadow param", ((live) => live)(123), live);
var moduleVar = 1;
function moduleFn() {}
let moduleLet = 2;
console.log("globals", globalThis.moduleVar, globalThis.moduleFn, globalThis.moduleLet);
