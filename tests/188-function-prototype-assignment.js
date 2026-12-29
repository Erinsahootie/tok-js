// Ordinary/generator prototype assignment before first read
// keeps {writable, non-enumerable, non-configurable}; class
// prototype assignment is ignored sloppy, throws strict;
// name/length assignment likewise.
function F() {}
F.prototype = { x: 1 };
console.log("fn", F.prototype.x,
  JSON.stringify(Object.getOwnPropertyDescriptor(F, "prototype")
    .enumerable),
  Object.getOwnPropertyDescriptor(F, "prototype").configurable,
  Object.getOwnPropertyDescriptor(F, "prototype").writable);
function* G() {}
G.prototype = { y: 2 };
console.log("gen", G.prototype.y);
class C {}
var cp = C.prototype;
C.prototype = {};
console.log("class-sloppy", C.prototype === cp,
  Object.getOwnPropertyDescriptor(C, "prototype").writable);
function H(a) {}
H.name = "Z"; H.length = 9;
console.log("name-length", H.name, H.length);
console.log("strict", (function () {
  "use strict";
  var out = [];
  try { C.prototype = {}; } catch (e) { out.push(e.name); }
  try { H.name = "Z"; } catch (e) { out.push(e.name); }
  try { H.length = 9; } catch (e) { out.push(e.name); }
  try { Array.prototype = {}; } catch (e) { out.push(e.name); }
  return out.join(",");
})());
var arrow = () => {};
arrow.prototype = { z: 3 };
console.log("arrow-add", arrow.prototype.z,
  Object.getOwnPropertyDescriptor(arrow, "prototype").enumerable);
