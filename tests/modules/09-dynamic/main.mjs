console.log("main start");
console.log("meta", typeof import.meta.url, import.meta.url.endsWith("main.mjs"));
const ns = await import("./lazy.mjs");
console.log("dynamic", ns.lazyVal, ns.default);
const ns2 = await import("./lazy.mjs");
console.log("same ns", ns === ns2);
try { await import("./missing.mjs"); console.log("missing ok"); }
catch (e) { console.log("missing dynamic", e.name); }
