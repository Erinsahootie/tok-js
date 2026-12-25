// Non-writable Array length (Test262 Array exotic
// [[DefineOwnProperty]] + mutator [[Set]] order): creating
// an index at/past the length fails on 'length', mutators
// partially mutate then throw on the final length set, and
// even zero-arg push/unshift/splice and empty pop throw.
function t(n, f) {
  try { console.log(n, JSON.stringify(f())); }
  catch (e) { console.log(n, "ERR", e.name, e.message); }
}
function locked() {
  const a = [1, 2, 3];
  Object.defineProperty(a, "length", { writable: false });
  return a;
}
t("desc", () => Object.getOwnPropertyDescriptor(locked(), "length"));
t("push", () => { const a = locked();
  try { return a.push(4); } catch (e) { return [e.name, e.message, a]; } });
t("push0", () => { const a = locked();
  try { return a.push(); } catch (e) { return [e.name, a]; } });
t("pop", () => { const a = locked();
  try { return a.pop(); } catch (e) { return [e.name, a, 2 in a]; } });
t("pop-empty", () => { const a = [];
  Object.defineProperty(a, "length", { writable: false });
  try { return a.pop(); } catch (e) { return [e.name, a]; } });
t("shift", () => { const a = locked();
  try { return a.shift(); } catch (e) { return [e.name, a]; } });
t("unshift", () => { const a = locked();
  try { return a.unshift(0); } catch (e) { return [e.name, a]; } });
t("unshift0", () => { const a = locked();
  try { return a.unshift(); } catch (e) { return [e.name, a]; } });
t("splice-delete", () => { const a = locked();
  try { return a.splice(1, 1); } catch (e) { return [e.name, a]; } });
t("splice-insert", () => { const a = locked();
  try { return a.splice(1, 0, 9); } catch (e) { return [e.name, a]; } });
t("splice-replace", () => { const a = locked();
  try { return a.splice(1, 1, 9); } catch (e) { return [e.name, a]; } });
t("splice0", () => { const a = locked();
  try { return a.splice(); } catch (e) { return [e.name, a]; } });
t("fill", () => locked().fill(9));
t("copyWithin", () => locked().copyWithin(0, 1));
t("sort", () => { const a = [3, 1, 2];
  Object.defineProperty(a, "length", { writable: false });
  return a.sort(); });
t("reverse", () => locked().reverse());
t("length-assign-sloppy", () => { const a = locked();
  a.length = 1; return a; });
t("length-assign-strict", () => { "use strict"; const a = locked();
  try { a.length = 1; } catch (e) { return e.message; } return a; });
t("length-assign-same-strict", () => { "use strict";
  const a = locked();
  try { a.length = 3; } catch (e) { return e.message; } return a; });
t("index-beyond-sloppy", () => { const a = locked();
  a[5] = 9; return [a.length, a[5]]; });
t("index-at-length-sloppy", () => { const a = locked();
  a[3] = 9; return [a.length, a[3]]; });
t("index-beyond-strict", () => { "use strict"; const a = locked();
  try { a[5] = 9; } catch (e) { return e.message; } return a; });
t("index-within", () => { const a = locked(); a[0] = 9; return a; });
t("delete-index", () => { const a = locked();
  return [delete a[1], a.length, 1 in a]; });
t("proto-setter-beyond", () => { const a = locked();
  let got = null;
  Object.defineProperty(Array.prototype, "5", {
    set(v) { got = v; }, configurable: true });
  try { a[5] = 9; } finally { delete Array.prototype[5]; }
  return [got, a.length]; });
