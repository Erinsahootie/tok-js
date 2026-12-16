try { throw new Error("boom"); } catch (e) { console.log("caught", e.message); }
try { null.x; } catch (e) { console.log(e.name); }
try { undefinedFn(); } catch (e) { console.log(e.name); }
try { console.log("in try"); } finally { console.log("finally"); }
function mayThrow(x) { if (x < 0) throw "negative"; return x * 2; }
try { console.log(mayThrow(5)); console.log(mayThrow(-1)); } catch (e) { console.log("err", e); }
console.log("after");
let out = "";
for (let i = 0; i < 3; i++) {
  try { if (i === 1) throw i; out += "ok" + i; }
  catch (e) { out += "err" + e; }
  finally { out += ";"; }
}
console.log(out);
console.log(typeof notDefinedAnywhere);
