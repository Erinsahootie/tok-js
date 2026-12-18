var o = {a: 1, b: 2};
var p;
for (p in o) console.log(p, o[p]);
var q = {};
for (q.x in o) console.log(q.x);
for (p of ["x", "y"]) console.log(p);
console.log("a" in o, "z" in o);
for (var i = 0; i < 2; i++) console.log(i);
