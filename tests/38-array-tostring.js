// Array.prototype.toString delegates to join; it used to
// recurse through ToPrimitive until the handler stack died,
// so String([1,2]) never returned.
console.log([1, 2].toString(), String([1, 2]), "" + [1, 2]);
console.log([].toString(), String([]), [[1, 2], [3]].toString());
console.log([null, undefined, "a"].toString());
console.log([1, , 3].toString());
const a = [1, 2];
a.join = function () { return "custom-join"; };
console.log(a.toString(), String(a));
const b = [1, 2];
b.join = 42;
console.log(b.toString());
console.log(Array.prototype.toString.call([4, 5]));
console.log(`${[6, 7]}`, [8, 9] + "");
const c = [{ toString() { return "obj"; } }, 1];
console.log(c.toString());
