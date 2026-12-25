// Annex B escape/unescape + String HTML wrappers
for (const s of ["", "abc XYZ09 @*_+-./", "éĀ😀\uD800", "~!#$%^&()={}[]|\\:;\"'<>?,`"])
  console.log(JSON.stringify(escape(s)));
for (const s of ["%41%u0100", "%", "%2", "%zz", "%u12", "a+b", "%E9", "%uD83D%uDE00", "%uD800x"])
  console.log(s, JSON.stringify(unescape(s)));
console.log(escape(), unescape(), escape(null), unescape(123), escape.length, unescape.length);
console.log(unescape(escape("héllo wörld 😀")));
for (const m of ["anchor","big","blink","bold","fixed","fontcolor","fontsize","italics","link","small","strike","sub","sup"])
  console.log(m, "a<b"[m]('x"y&'), String.prototype[m].length);
console.log(String.prototype.anchor.call(123, "n"));
try { String.prototype.big.call(null); } catch (e) { console.log(e.name, e.message); }
try { String.prototype.link.call(undefined, "u"); } catch (e) { console.log(e.name, e.message); }
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(globalThis, "escape")));
console.log(JSON.stringify(Object.getOwnPropertyDescriptor(String.prototype, "bold")));
