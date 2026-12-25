// Tagged template identity is per call site (GetTemplateObject):
// one frozen template object per site, reused on every evaluation
// of that site, distinct across sites even with identical text,
// and distinct across recompiles of the same source. Was cached
// by cooked+raw content, so distinct sites shared one object --
// breaking styled-components/emotion-style identity caches.
function tag(s, ...v) { return s; }

// distinct sites, identical text
console.log("diffSites", tag`x` === tag`x`, tag`` === tag``);
console.log("diffSitesSub", tag`a${1}b` === tag`a${2}b`);
console.log("rawDistinct", tag`x`.raw === tag`x`.raw);

// same site: loop, recursion, substitutions do not affect identity
let a = [];
for (let i = 0; i < 3; i++) a.push(tag`y${i}z`);
console.log("sameSiteLoop", a[0] === a[1] && a[1] === a[2],
  a[0][0], a[0][1], a[0].raw[0], a[0].raw[1], a[0].length);
function same(v) { return tag`a${v}b`; }
console.log("substSameSite", same(1) === same(2), same(1).raw === same(2).raw);
function rec(n) { let s = tag`r`; return n ? [s, rec(n - 1)[0]] : [s]; }
let r = rec(2);
console.log("recursion", r[0] === r[1]);
function onlySub(v) { return tag`${v}`; }
console.log("onlySub", onlySub(1) === onlySub(2),
  onlySub(1).length, JSON.stringify(onlySub(1)[0]),
  JSON.stringify(onlySub(1)[1]));

// frozen cooked + raw, descriptors, prototypes
console.log("frozen", Object.isFrozen(a[0]), Object.isFrozen(a[0].raw),
  a[0] === a[0].raw, Array.isArray(a[0]), Array.isArray(a[0].raw));
console.log("rawDesc", JSON.stringify(Object.getOwnPropertyDescriptor(a[0], "raw")));
console.log("elemDesc", JSON.stringify(Object.getOwnPropertyDescriptor(a[0], "0")));
console.log("lenDesc", JSON.stringify(Object.getOwnPropertyDescriptor(a[0], "length")));
console.log("proto", Object.getPrototypeOf(a[0]) === Array.prototype,
  Object.getPrototypeOf(a[0].raw) === Array.prototype);
console.log("keys", Object.keys(a[0]).join(","));
try { a[0][0] = "mut"; } catch (e) { console.log("mutErr", e.name); }
console.log("afterMut", a[0][0]);

// cooked vs raw escapes; invalid escapes cook to undefined (tagged only)
console.log("escapes", JSON.stringify(tag`a\nb`[0]),
  JSON.stringify(tag`a\nb`.raw[0]));
console.log("invalidEscape", tag`\u`[0], JSON.stringify(tag`\u`.raw[0]),
  tag`\xZZ`[0], tag`\u{110000}`[0]);
function inv() { return tag`\u{110000}`; }
console.log("invalidSameSite", inv() === inv(), inv()[0], inv().raw[0]);
try { eval("`\\u`"); console.log("untaggedInvalid", "no throw"); }
catch (e) { console.log("untaggedInvalid", e.name); }
console.log("lineBreak", JSON.stringify(tag`p
q`[0]), JSON.stringify(tag`p
q`.raw[0]));

// recompiles are distinct sites: eval and Function, same source twice
let e1 = eval("tag`x`"), e2 = eval("tag`x`");
console.log("evalDiff", e1 === e2, e1 === tag`x`);
let f1 = new Function("tag", "return tag`x`");
let f2 = new Function("tag", "return tag`x`");
console.log("funcDiff", f1(tag) === f2(tag), f1(tag) === f1(tag));

// nested templates: outer site stable, inner sites distinct
function nest() { return tag`a${tag`b`}c`; }
console.log("nested", nest() === nest(), tag`a${tag`b`}c` === tag`a${tag`b`}c`);

// class method/getter/static/field, arrow, default param, generator
class C {
  m() { return tag`m`; }
  get g() { return tag`g`; }
  static s() { return tag`st`; }
  f = tag`field`;
}
let c = new C();
console.log("class", c.m() === c.m(), c.g === c.g, c.m() === c.g,
  C.s() === C.s(), new C().f === new C().f);
let ar = () => tag`ar`;
console.log("arrow", ar() === ar());
function dp(x = tag`dp`) { return x; }
console.log("defaultParam", dp() === dp());
function* gen() { yield tag`gen`; yield tag`gen`; }
let g = gen();
console.log("genDiffSites", g.next().value === g.next().value);
function* gen2() { for (let i = 0; i < 2; i++) yield tag`gen2`; }
let g2 = gen2();
console.log("genSameSite", g2.next().value === g2.next().value);

// member tag: distinct sites differ, same site stable
let obj = { tag };
console.log("member", obj.tag`m` === obj.tag`m`);
function viaObj() { return obj.tag`m`; }
console.log("memberSameSite", viaObj() === viaObj());

// identity-keyed cache (styled-components pattern)
let wm = new WeakMap();
function styled(v) { return tag`color:${v}`; }
wm.set(styled("red"), 42);
console.log("weakmapSameSite", wm.get(styled("blue")));
let wm2 = new WeakMap();
wm2.set(tag`color:${"red"}`, 1);
console.log("weakmapDiffSite", wm2.get(tag`color:${"red"}`));

// identity survives allocation pressure (cache is GC-rooted)
let first = same(0);
for (let i = 0; i < 20000; i++) { let o = { a: i, b: [i, i + 1] }; }
console.log("afterAlloc", same(1) === first);

// substitutions still arrive in order
function tag2(s, ...v) { return [s.length, v.join(",")].join("|"); }
console.log("subs", tag2`a${1}b${2}c`);
console.log("107 ok");
