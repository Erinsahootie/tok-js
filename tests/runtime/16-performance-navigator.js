// performance / navigator shapes (values are runtime-specific)
console.log(typeof performance.now(), performance.now() >= 0);
const t0 = performance.now();
setTimeout(() => {
  console.log(performance.now() >= t0);
  console.log(performance.timeOrigin > 0,
    Math.abs(performance.timeOrigin + performance.now() - Date.now()) < 5000);
  performance.mark("start-mark");
  const measure = performance.measure("span", { start: 0 });
  console.log(measure.name, measure.entryType, measure.duration >= 0);
  console.log(performance.getEntriesByType("mark").length,
    performance.getEntriesByName("span").length,
    performance.getEntries().length >= 2);
  performance.clearMarks();
  console.log(performance.getEntriesByType("mark").length);
  console.log(performance instanceof Performance,
    Object.prototype.toString.call(performance));
  console.log(/^[A-Za-z][A-Za-z0-9._-]*\/[0-9]/.test(navigator.userAgent),
    typeof navigator.userAgent, navigator.hardwareConcurrency > 0);
}, 5);
