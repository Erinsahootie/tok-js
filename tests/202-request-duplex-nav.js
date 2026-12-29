// Request duplex + navigation flags.
var r = new Request("https://example.test/", {
  method: "POST", body: "hi", duplex: "half"
});
console.log(r.duplex, r.method, r.isHistoryNavigation,
  r.isReloadNavigation, r.destination, r.keepalive);
var r2 = new Request("https://example.test/");
console.log(r2.duplex, r2.clone().duplex);
console.log(Object.keys(Request.prototype).sort()
  .filter(function (k) { return k !== "attribute" && k !== "textStream"; }).join(","));
