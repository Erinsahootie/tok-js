// ToPropertyKey of bool/null/undefined (WPT scrollend tmp-root
// overflow, 2026-12-18): keyToKeyAt recursed via toPrimAt on the
// same primitive forever. testharness do_substitution hits this
// on every assert message: substitutions[components[i+1]] with
// i+1 past the split array's end is obj[undefined].
let o = {};
o[undefined] = 1; o[null] = 2; o[true] = 3; o[false] = 4;
console.log(o.undefined, o.null, o.true, o.false);
console.log(o[undefined], o[null], o[true], o[false]);
console.log(undefined in o, null in o, true in o);
let subs = { expected: "2", actual: "1" };
let components = ["", "expected", " but got ", "actual", ""];
let rv = [];
for (let i = 0; i < components.length; i += 2) {
  if (components[i]) rv.push(components[i]);
  if (subs[components[i + 1]]) rv.push(String(subs[components[i + 1]]));
}
console.log(rv.join("|"));
let a = [10, 20];
console.log(a[undefined], a[null], a[true]);
delete o[undefined];
console.log("undefined" in o, o[undefined]);
console.log(Object.keys(o).sort().join(","));
