// Round 99: duplicate named capture groups in disjoint
// alternatives (ES2025).
function t(code) {
  try {
    var r = eval(code);
    console.log(r && r.groups ? JSON.stringify(r.groups) +
      " " + r[0] : r);
  } catch (e) {
    console.log(e.name + ": " +
      e.message.replace(/ at line \d+$/, ""));
  }
}
t("/(?<a>x)|(?<a>y)/.exec('x')");
t("/(?<a>x)|(?<a>y)/.exec('y')");
t("/(?<a>x)|(?<a>y)|(?<a>z)/.exec('z')");
t("/((?<a>x)|(?<a>y))/.exec('y')");
t("/(?:(?<a>x)|(?<a>y))(?<b>z)/.exec('yz')");
t("/(?<a>x)(?<a>y)/");
t("/(?:(?<a>x)|(?<a>y))(?<a>z)/");
t("/(?<a>x)(?:(?<a>y)|z)/");
t("/(?=(?<a>x))(?<a>y)/");
t("/(?<a>x)|(?<a>y)(?<a>z)/");
t("/(?:(?<a>x)|(?<b>y))(?<a>z)/");
t("/(?:(?<a>x)|(?<a>y))?/.exec('z')");
t("/(?:(?<a>x)|(?<a>y))\\k<a>/.exec('yy')");
t("/(?:(?<a>x)|(?<a>y))\\k<a>/.exec('yx')");
t("/(?:(?<a>x)|(?<a>y))\\k<a>/.exec('xx')");
t("/(?<a>x)|\\k<a>/.exec('x')");
t("'y'.replace(/(?<a>x)|(?<a>y)/, '[$<a>]')");
t("'x'.replace(/(?<a>x)|(?<a>y)/, '[$<a>]')");
t("'2024'.replace(/(?<y>\\d{4})|(?<y>\\d{2})/, '<$<y>>')");
var m = /(?<a>x)|(?<a>y)/d.exec("y");
console.log(JSON.stringify(m.indices.groups), m[1], m[2]);
var m2 = /(?<a>x)|(?<a>y)/d.exec("x");
console.log(JSON.stringify(m2.indices.groups), m2[1], m2[2]);
console.log(Object.keys(/(?<a>x)|(?<a>y)/.exec("x").groups));
console.log("a1 b2".match(/(?<k>[a-z])(?<v>\\d)|(?<k2>[a-z])(?<v>\\d)/g));
t("/(?<a>x)+|(?<a>y)/.exec('xx')");
t("/x|(?<a>y)|(?<a>z)/.exec('z')");
t("/(?<a>x)|y|(?<a>z)/.exec('z')");
t("/(?:a|(?<x>b))|(?:c|(?<x>d))/.exec('d')");
t("/(?:a|(?<x>b))(?:c|(?<x>d))/");
