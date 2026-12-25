// Huge repeat/padStart/padEnd: RangeError, not a hang.
function t(label, fn) {
  try { const r = fn(); console.log(label, "=>", r.length); }
  catch (e) { console.log(label, "ERR", e.constructor.name + ": " + e.message); }
}
t("repeat huge", () => "a".repeat(2 ** 31));
t("repeat inf", () => "a".repeat(Infinity));
t("repeat neg", () => "a".repeat(-1));
t("repeat neg frac", () => "a".repeat(-0.5));
t("padStart huge", () => "a".padStart(2 ** 31));
t("padEnd huge", () => "a".padEnd(2 ** 31, "xy"));
t("repeat ok", () => "ab".repeat(1000));
t("repeat zero", () => "ab".repeat(0));
t("repeat empty huge", () => "".repeat(2 ** 31));
t("pad ok", () => "a".padStart(1000, "xy"));
t("padEnd ok", () => "a".padEnd(1000, "xy"));
console.log("done");
