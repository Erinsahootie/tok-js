// Round 158 (Test262 lexical grammar): DecimalLiteral with
// trailing dot -- 5., 5.e2, 5..toString() -- plus .5 forms.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("trailing dot", () => [5., 5..toString(), 5.e2, 5.E-1]);
t("leading dot", () => [.5, .5e2, .25.toString()]);
t("separators", () => [1_000., 1_000.5, 1e1_0, 0b1_0, 0xff]);
t("in exprs", () => [5. + .5, [5., .5].length, 5..toFixed(1)]);
t("bad dot name", () => eval("5.toString()"));
t("bad separator dot", () => eval("1_.5"));
t("bad separator after dot", () => eval("1._5"));
t("bigint dot", () => eval("5.n"));
t("bad hex separator", () => eval("0x_ff"));
