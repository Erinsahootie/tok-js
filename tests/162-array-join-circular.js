// Round 162 (Array join/toString): cyclic arrays join the
// cyclic element as "" instead of recursing to a crash.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("self join", () => { const a = [1]; a.push(a); return a.join(","); });
t("self toString", () => { const a = [1]; a.push(a); return a.toString(); });
t("self String", () => { const a = []; a.push(a); return String(a); });
t("self template", () => { const a = [1]; a.push(a); return `${a}`; });
t("mutual", () => {
  const a = [1], b = [2];
  a.push(b); b.push(a);
  return [a.join("-"), b.join("-")];
});
t("repeated non-cyclic", () => {
  const inner = [1, 2];
  return [inner, inner].join("|");
});
t("nested", () => [[1, [2, 3]], 4].join("-"));
t("generic receiver", () =>
  Array.prototype.join.call({ 0: "a", 1: "b", length: 2 }, "-"));
t("symbol element", () => [Symbol("s")].join(","));
