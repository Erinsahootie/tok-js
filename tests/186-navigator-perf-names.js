// Navigator constructor + performance entry type names
console.log(typeof Navigator, navigator instanceof Navigator);
try { new Navigator(); } catch (e) { console.log(e.name, e.message); }
console.log(typeof navigator.userAgent, navigator.language);
console.log(typeof PerformanceObserverEntryList, typeof PerformanceResourceTiming);
try { new PerformanceResourceTiming(); } catch (e) { console.log(e.name, e.message); }
console.log(PerformanceResourceTiming.prototype instanceof PerformanceEntry);
let obs = new PerformanceObserver((list) => {
  console.log(list instanceof PerformanceObserverEntryList,
    list.getEntriesByType("mark").length);
});
obs.observe({ entryTypes: ["mark"] });
performance.mark("round186");
