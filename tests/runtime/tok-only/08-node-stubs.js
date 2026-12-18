// RT4 honest stubs: present, throwing ERR_NOT_IMPLEMENTED
function check(label, fn) {
  try { fn(); console.log(label, "no-throw"); }
  catch (e) { console.log(label, e.code); }
}
check("child_process.spawn", () => require("node:child_process").spawn("ls"));
check("net.createServer", () => require("node:net").createServer(() => {}));
check("http.createServer", () => require("node:http").createServer(() => {}));
check("https.createServer", () => require("node:https").createServer(() => {}));
check("crypto.createHash", () => require("node:crypto").createHash("sha256"));
check("worker_threads.Worker", () => new (require("node:worker_threads").Worker)("x.js"));
check("fs.watch", () => require("node:fs").watch("."));
check("vm.createContext", () => require("node:vm").createContext({}));
console.log("versions", process.versions.tok === process.versions.node);
console.log("require-esm", (() => {
  try {
    require("../node_fixtures/lib/esm-dep.mjs");
    return "no-throw";
  } catch (e) { return e.code; }
})());
