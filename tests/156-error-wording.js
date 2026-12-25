// Round 156 (Test262 error messages): Node-exact wording
// for common TypeError/SyntaxError/DataCloneError paths.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("fromEntries value", () => Object.fromEntries([5]));
t("fromEntries string", () => Object.fromEntries(["ab"]));
t("structuredClone function", () => structuredClone(() => {}));
t("structuredClone symbol", () => structuredClone(Symbol("s")));
t("delete unqualified", () =>
  eval('"use strict"; delete x;'));
t("destructure null", () => {
  const { a } = null;
  return a;
});
t("destructure undefined", () => {
  const [first] = undefined;
  return first;
});
t("call non-function", () =>
  Function.prototype.call.call(42));
t("apply non-function", () =>
  Function.prototype.apply.call(42, null, []));
t("apply primitive list", () =>
  (function () {}).apply(null, 42));
(async () => {
  const response = new Response("hi");
  await response.text();
  try { response.clone(); console.log("response clone", JSON.stringify("ok")); }
  catch (e) {
    console.log("response clone", JSON.stringify(e.name + ": " + e.message));
  }
  const request = new Request("https://example.com/",
    { method: "POST", body: "hi" });
  await request.text();
  try { request.clone(); console.log("request clone", JSON.stringify("ok")); }
  catch (e) {
    console.log("request clone", JSON.stringify(e.name + ": " + e.message));
  }
})();
