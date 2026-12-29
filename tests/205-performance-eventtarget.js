// Performance is an EventTarget with the resource-timing
// buffer-full handler property.
console.log(performance instanceof EventTarget,
  typeof performance.addEventListener,
  typeof performance.now(), performance.timeOrigin > 0);
console.log("onresourcetimingbufferfull" in
    Performance.prototype,
  performance.onresourcetimingbufferfull);
var seen = 0;
performance.addEventListener("resourcetimingbufferfull",
  function () { seen++; });
performance.dispatchEvent(new Event("resourcetimingbufferfull"));
console.log(seen);
console.log(Object.keys(Performance.prototype).sort().filter(k=>k!=="timing").join(",")); // Bun timing
