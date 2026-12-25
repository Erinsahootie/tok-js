// Global var bindings are instantiated (undefined) before
// a classic script runs: Bing's `var BM = BM || {}` read
// BM before assignment and threw ReferenceError in Pluto,
// killing its whole bundle chain (2026-12-24).
console.log(typeof LaterVar);
var LaterVar = 5;
console.log(LaterVar);
var BM = BM || {};
BM.x = 1;
console.log(typeof BM, BM.x);
if (false) { var InBlock = 1; }
console.log(typeof InBlock);
