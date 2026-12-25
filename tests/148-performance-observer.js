// Round 148 (WPT performance-timeline + Node perf_hooks):
// PerformanceObserver over mark/measure, buffered delivery,
// takeRecords/disconnect, perf_hooks wiring and
// monitorEventLoopDelay shape.
const perfHooks = require("perf_hooks");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("supported", () => PerformanceObserver.supportedEntryTypes);
t("perf_hooks same", () => [
  perfHooks.PerformanceObserver === PerformanceObserver,
  perfHooks.performance === performance,
  typeof perfHooks.monitorEventLoopDelay]);
t("validation", () => {
  const out = [];
  for (const attempt of [
    () => new PerformanceObserver("nope"),
    () => new PerformanceObserver(() => {}).observe(),
    () => new PerformanceObserver(() => {}).observe({})
  ]) {
    try { attempt(); out.push("ok"); }
    catch (e) { out.push(e.name + ": " + e.message); }
  }
  return out;
});
t("histogram", () => {
  const histogram = perfHooks.monitorEventLoopDelay();
  const enabled = histogram.enable();
  const disabled = histogram.disable();
  histogram.reset();
  return [enabled, disabled, typeof histogram.min,
    typeof histogram.max, typeof histogram.mean,
    typeof histogram.percentile];
});
(async () => {
  performance.mark("m1");
  performance.measure("meas");
  const seen = [];
  const observer = new PerformanceObserver((list, obs) => {
    for (const entry of list.getEntries())
      seen.push(entry.name + ":" + entry.entryType);
    seen.push("observer:" + (obs === observer));
  });
  observer.observe({ entryTypes: ["mark", "measure"], buffered: true });
  performance.mark("m2");
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log("entries", JSON.stringify(seen.sort()));
  const records = observer.takeRecords();
  console.log("takeRecords", JSON.stringify(records.length));
  observer.disconnect();
  performance.mark("m3");
  await new Promise((resolve) => setTimeout(resolve, 20));
  console.log("after disconnect", JSON.stringify(seen.sort()));
})();
