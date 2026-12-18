// Console format + counters + groups
console.log("%s=%d", "answer", 42);
console.log("%i %f %j", 3.9, 2.5, { a: [1, 2] });
console.log("100%%");
console.log("%s %s", "text", 7);
console.log("plain", 1, true, null, undefined);
console.info("info-line");
console.debug("debug-line");
console.count("hits");
console.count("hits");
console.count();
console.countReset("hits");
console.count("hits");
console.group("group-label");
console.log("inside");
console.groupEnd();
console.log("outside");
console.assert(true, "not shown");
console.log(Object.keys(console).length > 10);
console.time("t");
console.log(typeof console.timeEnd);
console.log(typeof console.table, typeof console.trace,
  typeof console.assert, typeof console.groupCollapsed);
