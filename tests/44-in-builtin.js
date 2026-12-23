// `in` on builtin constructors/objects (Google og.js:
// `'prototype' in Array` threw, apps-grid handler never attached).
function f() {}
console.log("prototype" in f, "prototype" in Array, "call" in f,
  "nope" in f, "length" in Array, "name" in Array,
  "from" in Array, "isArray" in Array, "nope" in Array,
  "PI" in Math, "max" in Math, "nope" in Math,
  "prototype" in (() => {}), "parse" in JSON);
try { console.log("x" in 1); } catch (e) { console.log(e.name); }
try { console.log("x" in "str"); } catch (e) { console.log(e.name); }
try { console.log("x" in null); } catch (e) { console.log(e.name); }
