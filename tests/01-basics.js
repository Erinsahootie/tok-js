console.log(1 + 2 * 3, (1 + 2) * 3, 10 / 4, 10 % 3, 2 ** 10);
console.log("hello" + " " + "world", "n=" + 42, 1 + "2", "5" - 2);
console.log(true, false, null, undefined, typeof 1, typeof "s", typeof true, typeof null, typeof undefined, typeof {});
let x = 5; x += 3; x *= 2; console.log(x, x++, x, ++x, x);
console.log(1 < 2, 2 <= 2, 3 > 4, "a" < "b", 1 === 1, 1 === "1", 1 == "1", null == undefined, NaN === NaN);
console.log(!true, !0, !"", !"x", 0 || "fallback", 1 && 2, null ?? "def", 0 ?? "def");
console.log(0.1 + 0.2, 1 / 3, 100 / 7, 1e21, 1.5e-7, -0, Infinity, -Infinity);
let a = 10; if (a > 5) console.log("big"); else console.log("small");
console.log(a > 5 ? "yes" : "no");
for (let i = 0; i < 5; i++) console.log(i);
let s = 0; let i = 1; while (i <= 100) { s += i; i++; } console.log(s);
do { console.log("once"); } while (false);
for (let i = 0; i < 10; i++) { if (i === 3) continue; if (i === 6) break; console.log(i); }
switch (2) { case 1: console.log("one"); break; case 2: console.log("two"); case 3: console.log("three"); break; default: console.log("other"); }
console.log(`template ${1 + 2} and ${"str"} end`);
console.log("abc".length, "hello".toUpperCase(), "HELLO".toLowerCase(), "  pad  ".trim());
console.log("hello world".slice(6), "hello".substring(1, 3), "hello".indexOf("l"), "hello".includes("ell"));
console.log("a,b,c".split(","), "abc".charAt(1), "abc".charCodeAt(0), "ab".repeat(3));
console.log("hello".startsWith("he"), "hello".endsWith("lo"), "hello".replace("l", "L"));
console.log(parseInt("42px"), parseInt("ff", 16), parseFloat("3.14xyz"), isNaN(NaN), isFinite(1/0));
console.log(Math.floor(3.7), Math.ceil(3.2), Math.abs(-5), Math.sqrt(16), Math.pow(2, 8), Math.max(1, 9, 3), Math.min(4, 2), Math.round(2.5), Math.PI > 3.14);
