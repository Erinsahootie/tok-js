// RegExp: literals, constructor, flags, lastIndex, exec/test,
// String match/matchAll/search/replace/replaceAll/split,
// division-vs-regex disambiguation, syntax errors, GC pressure.
console.log(/abc/.test("xxabcxx"), /abc/.test("ab"), /a.c/.test("axc"),
  /a.c/.test("a\nc"), /a.c/s.test("a\nc"), /ABC/i.test("abc"));
console.log(/a(b+)c/.exec("xabbc"), /z/.exec("abc"), /a/.exec("ba").index);
console.log(/(a|b)(c|d)/.exec("bd"), /(a+)(b*)/.exec("aab"),
  /(a)|(b)/.exec("b"), /(?:ab)+/.exec("ababab"));
console.log(/a*/.exec("b"), /a+?/.exec("aaa"), /a+?b/.exec("aab"),
  /a{2,3}/.exec("aaaa"), /a{2,3}?/.exec("aaaa"), /a{2,}/.exec("aaaa"),
  /a{3}/.exec("aa"), /(ab){2}/.exec("ababab"));
console.log(/[a-cx-z]+/.exec("abcxyz"), /[^a-c]+/.exec("abcXYZ"),
  /[]/.test("a"), /[^]/.test("\n"), /[\d]+/.exec("ab12"),
  /[a\-c]/.test("-"), /[]]/.test("]"), /[a-c]/i.test("B"));
console.log(/\d+\.\d+/.exec("pi=3.14"), /\w+@\w+\.com/.test("a@b.com"),
  /\s/.test("a b"), /\S+/.exec("  hi  "), /\D+/.exec("12ab34"),
  /\W/.test("a b"), /\bfoo\b/.test("a foo b"), /\Bfoo/.test("xfoo"));
console.log(/^b/m.test("a\nb"), /a$/m.test("a\nb"), /^a/.test("ba"),
  /a$/.test("ab"), /^$/.test(""), /a$/.test("a\n"));
console.log(/(a+)\1/.exec("aaaa"), /(a+)\1/.exec("aaa"),
  /(?<w>\w+) \k<w>/.test("hi hi"), /(?<w>\w+) \k<w>/.test("hi ho"));
console.log(/x(?=y)/.exec("xy"), /x(?!y)/.exec("xz"),
  /(?<=x)y/.exec("xy"), /(?<!x)y/.exec("zy"),
  /(?<=(a+))b/.exec("aaab"), /\d+(?= dollars)/.exec("42 dollars"));
console.log(/(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})/.exec("2024-01-02").groups);
console.log("2024-01-02".replace(/(?<y>\d+)-(?<m>\d+)-(?<d>\d+)/,
  "$<d>/$<m>/$<y>"));
console.log(/(a*)*/.exec("aa"), /(a*)*/.exec("b"), /(a*)+/.exec("b"),
  /(?:(a)|b)+/.exec("ab"), /(a?){2}/.exec(""), /(a?){0,2}/.exec(""));
console.log(/a|ab/.exec("ab"), /ab|a/.exec("ab"),
  /(a|ab)(c|bcd)/.exec("abcd"), /(a|ab)(c|bcd)(d*)/.exec("abcd"));
// flags, source, identity, props
const rf = /a\/b/gimsuyd;
console.log(rf.source, rf.flags, rf.global, rf.ignoreCase, rf.multiline,
  rf.dotAll, rf.unicode, rf.sticky, rf.hasIndices, String(rf), rf);
console.log(/a/.source, new RegExp("").source, new RegExp().source,
  typeof /a/, /a/ instanceof RegExp, Object.prototype.toString.call(/a/),
  RegExp.length, RegExp.prototype.exec.length, Object.keys(/a/g),
  JSON.stringify(/a/g));
const r1 = /a/g;
console.log(RegExp(r1) === r1, new RegExp(r1) === r1,
  new RegExp(r1, "i").flags, new RegExp("a+", "g").test("aaa"),
  RegExp("b").test("abc"));
let rsrc = /a/; rsrc.source = "b";
console.log(rsrc.source, delete rsrc.lastIndex, rsrc.lastIndex);
// lastIndex semantics
let rg = /a/g;
console.log(rg.test("aa"), rg.lastIndex, rg.test("aa"), rg.lastIndex,
  rg.test("aa"), rg.lastIndex);
let ry = /b/y; ry.lastIndex = 1;
console.log(ry.exec("abc"), ry.lastIndex, ry.exec("abc"), ry.lastIndex);
let rn = /b/; rn.lastIndex = 5;
console.log(rn.exec("abc").index, rn.lastIndex);
let rneg = /b/g; rneg.lastIndex = -5;
console.log(rneg.exec("abc").index, rneg.lastIndex);
let rfloat = /a/g; rfloat.lastIndex = 1.7;
console.log(rfloat.exec("aaa").index, rfloat.lastIndex);
// indices flag
console.log(/b/d.exec("abc").indices, /(?<x>b)/d.exec("abc").indices.groups);
// String methods
console.log("abcabc".match(/b/g), "abc".match(/z/g), "aaa".match(/a*/g),
  "b".match(/a*/g), "".match(/a*/g), "abc".match("b")[0],
  "a.c".match(".")[0]);
let rm = /b/g; rm.lastIndex = 2;
console.log("abc".match(rm), rm.lastIndex);
console.log([...("a1b2".matchAll(/\d/g))].map(m => m[0] + m.index),
  "a1b2".matchAll(/\d/g));
let rma = /a/g; rma.lastIndex = 1;
console.log([...("aaa".matchAll(rma))].length, rma.lastIndex);
try { "abc".matchAll(/b/); } catch (e) { console.log(e.name, e.message); }
console.log("abcabc".search(/b/), "abc".search(/z/), "abc".search("b"),
  "ba".search(/a/y));
let rse = /b/g; rse.lastIndex = 2;
console.log("abcabc".search(rse), rse.lastIndex);
console.log("aaa".replace(/a/g, "b"), "aaa".replace(/a/, "b"),
  "abc".replace(/(b)/, "[$1]"), "abc".replace(/(b)(c)/, "$2$1"),
  "abc".replace(/(b)/, "$2$1"), "aaa".replace(/a/g, "$$-$&"),
  "abc".replace(/b/, "$`-$'"), "abc".replace("b", "$$$"),
  "abc".replace(/b/), "abc".replace());
console.log("a1b2".replace(/\d/g, m => +m * 10),
  "a1".replace(/(\d)/, (m, p, o, s) => m + p + o + s),
  "a1".replace(/(?<n>\d)/, (m, p, o, s, g) => g.n),
  "hello world".replace(/(\w+) (\w+)/, "$2 $1"));
let rrep = /a/g; rrep.lastIndex = 1;
console.log("aaa".replace(rrep, "b"), rrep.lastIndex);
let rrepy = /a/y; rrepy.lastIndex = 1;
console.log("aaa".replace(rrepy, "b"), rrepy.lastIndex);
console.log("aaa".replaceAll("a", "b"), "aaa".replaceAll(/a/g, "b"),
  "abc".replaceAll("", "-"));
try { "abc".replaceAll(/b/, "x"); } catch (e) {
  console.log(e.name, e.message);
}
console.log("a1b2".split(/(\d)/), "a,b,,c".split(/,/),
  "abc".split(/(?:)/), "abc".split(/x*/), "a1b".split(/\d/, 1),
  "abc".split(/b/, 0), "abc".split(/b/, -1), "".split(/a/),
  "".split(/(?:)/), "a1b2c".split(/\d/));
console.log("a,b,c".split(","), "abc".split(""), "abc".split("", 2),
  "abc".split(), "aXbXc".split("X", 2));
let rsp = /a/g; rsp.lastIndex = 1;
console.log("aaa".split(rsp), rsp.lastIndex);
// division vs regex disambiguation
let a = 10, b = 2;
console.log(a / b / 2, a / b, (a + b) / 3, [10, 20][1] / 4);
let x = 8; x /= 2;
console.log(x, 100 / 10 / 2 / 5);
function divRet() { return 20 / 4; }
function reRet() { return /a/; }
console.log(divRet(), reRet().test("a"));
let obj = { re: /x/, n: 6 };
console.log(obj.re.test("x"), obj.n / 2, ({ v: 9 }).v / 3);
console.log([/a/, /b/].length, !/a/.test("b"), typeof /a/,
  /a/.test("a") ? "yes" : "no");
let counter = 0;
if (/a/.test("a")) counter += 1;
while (counter < 3 && /b/.test("b")) counter += 1;
console.log(counter);
console.log("aaa".replace(/a/g, "b").length / 3);
let cls = class { m() { return /z/; } };
console.log(new cls().m().test("z"));
console.log((() => /q/)().test("q"), (() => 12)() / 4);
for (let i = 0; i < 2; i++) { if (!/a/.test("a")) console.log("bad"); }
console.log("loop-ok", `${/a/.test("a")}`, `${10 / 2}`);
// syntax errors via constructor (catchable)
for (const p of ["(", "a**", "[z-a]", "(?<x>a)(?<x>b)", "a{2,1}",
                 "[a", "\\", "x)", "(?=a", "\\k<x>(?<y>a)"]) {
  try { new RegExp(p); console.log("no-throw", p); }
  catch (e) { console.log(e.name, e.message); }
}
try { new RegExp("a", "x"); } catch (e) { console.log(e.name, e.message); }
try { new RegExp("a", "gg"); } catch (e) { console.log(e.name, e.message); }
try { new RegExp("\\a", "u"); } catch (e) { console.log(e.name, e.message); }
console.log(new RegExp("\\a").test("a"), /\x41/.test("A"),
  /A/.test("A"), /a{,3}/.test("a{,3}"), /\8/.test("8"),
  /(a)\2/.test("a\x02"), /[\b]/.test("\b"));
// moderate backtracking completes
console.log(/((a+)+)$/.test("aaaaaaaaaaaaaaaaaaaa"),
  /(a|aa)+$/.test("aaaaaaaaaaaaaaaaaaaa"),
  /^(\w+\s?)*$/.test("hello world foo"));
// GC pressure: many regexp objects + exec results, some retained
let keep = [];
let total = 0;
for (let i = 0; i < 20000; i++) {
  const r = new RegExp("a(b+)" + (i % 10), "g");
  const m = r.exec("xabb" + (i % 10) + "y");
  if (m) total += m[1].length + m.index;
  if (i % 5000 === 0) keep.push([r, m]);
  const lit = /z(\d+)/;
  if (lit.test("z42")) total += 1;
}
console.log("gc", total, keep.length, keep[0][0].source,
  keep[3][1][0], /final/.test("final"));
class MyRe extends RegExp {}
const mre = new MyRe("a+");
console.log(mre instanceof RegExp, mre instanceof MyRe, mre.test("aaa"),
  mre.source);
let blockOut = [];
if (true) {} /a/.test("a") && blockOut.push("block-re");
function fd2() {}
/b/.test("b") && blockOut.push("funcdecl-re");
console.log(blockOut.join(" "));
console.log("done");
