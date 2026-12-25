// Round 151 (Node node:test): basic runner API, hooks,
// skip/todo, mock. Reporter output differs between Node
// (spec, with durations) and tok-js (TAP), so the runner is
// exercised in a child process and only normalized facts
// are compared.
const testModule = require("node:test");
const cp = require("child_process");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("shape", () => [typeof testModule,
  Object.keys(testModule).sort(),
  typeof testModule.test, typeof testModule.describe,
  typeof testModule.it, typeof testModule.beforeEach]);
t("plain test module", () => require("test"));
t("mock fn", () => {
  const fn = testModule.mock.fn((a, b) => a + b);
  const result = fn(2, 3);
  fn(4, 5);
  return [result, fn.mock.callCount(),
    fn.mock.calls[0].arguments, fn.mock.calls[1].result];
});
t("mock method", () => {
  const object = { greet: () => "hi" };
  const mocked = testModule.mock.method(object, "greet",
    () => "mocked");
  const during = object.greet();
  mocked.mock.restore();
  return [during, object.greet(), mocked.mock.callCount()];
});
t("runner child", () => {
  const script = [
    "const {test,describe,it,beforeEach,afterEach,skip,todo} =" +
      " require('node:test');",
    "const assert = require('node:assert');",
    "let order = [];",
    "beforeEach(() => order.push('beforeEach'));",
    "afterEach(() => order.push('afterEach'));",
    "test('adds', () => { order.push('adds');" +
      " assert.strictEqual(1 + 1, 2); });",
    "it('works', async () => { order.push('works'); });",
    "describe('group', () => {",
    "  test('nested', () => { order.push('nested'); });",
    "});",
    "skip('skipped', () => { order.push('skipped'); });",
    "todo('later');",
    "setTimeout(() => console.log('final', order.join(',')), 50);"
  ].join("\n");
  const output = cp.execFileSync(process.execPath,
    ["-e", script], { encoding: "utf8" });
  return [
    output.includes("adds"), output.includes("works"),
    output.includes("nested"), output.includes("skipped"),
    output.includes("later"),
    /final beforeEach,adds,afterEach,beforeEach,works,afterEach,beforeEach,nested,afterEach/
      .test(output),
    /pass\D*3/.test(output), /fail\D*0/.test(output)
  ];
});
