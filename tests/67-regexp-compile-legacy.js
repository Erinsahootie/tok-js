// Annex B RegExp.prototype.compile + legacy statics
console.log(RegExp.prototype.compile.length, RegExp.prototype.compile.name);
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(RegExp.prototype, "compile")));
console.log(JSON.stringify(RegExp.input), JSON.stringify(RegExp.lastMatch), JSON.stringify(RegExp.$1));
console.log(Object.getOwnPropertyNames(RegExp).filter(k=>k!=="multiline"&&k!=="$*").join(",")); // Bun legacy
console.log(Object.keys(RegExp));
let r = /(a)(b)?/g;
r.exec("xab y");
console.log(RegExp.input, RegExp.$_, RegExp.lastMatch, RegExp["$&"], RegExp.lastParen, RegExp["$+"]);
console.log(RegExp.leftContext, RegExp["$`"], RegExp.rightContext, RegExp["$'"], RegExp.$1, RegExp.$2, JSON.stringify(RegExp.$3));
console.log("a-b".match(/(.)-(.)/) !== null, RegExp.$1, RegExp.$2, RegExp.lastMatch);
const d = Object.getOwnPropertyDescriptor(RegExp, "input");
console.log(d.enumerable, d.configurable, d.get.name, d.get.length, d.set.name, d.set.length);
const d1 = Object.getOwnPropertyDescriptor(RegExp, "$1");
console.log(d1.enumerable, d1.configurable, d1.get.name, d1.set.name);
RegExp.input = 123; console.log(RegExp.input, RegExp.$_);
RegExp.lastMatch = "zzz"; console.log(JSON.stringify(RegExp.lastMatch));
let r2 = /a/gi; r2.lastIndex = 5;
console.log(r2.compile("b+", "m") === r2, String(r2), r2.lastIndex);
console.log(r2.compile(/c/y) === r2, String(r2));
console.log(String(r2.compile()), String(r2.compile(undefined, "i")));
try { r2.compile("("); } catch (e) { console.log(e.name, e.message); }
try { r2.compile("a", "zz"); } catch (e) { console.log(e.name, e.message); }
try { RegExp.prototype.compile.call({}, "a"); } catch (e) { console.log(e.name, e.message); }
try { r2.compile(/b/, "i"); } catch (e) { console.log(e.name, e.message); }
console.log("compile" in RegExp.prototype, RegExp.hasOwnProperty("$9"), "$9" in RegExp);
