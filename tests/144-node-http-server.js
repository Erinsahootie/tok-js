// Round 144 (Node http): createServer loopback with fetch
// and http.get clients, headers, status, request body.
const http = require("http");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("shape", () => [typeof http.createServer, typeof http.Server,
  typeof http.Agent, http.METHODS.includes("GET"),
  http.STATUS_CODES[404]]);
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => {
    res.writeHead(201, { "x-a": "1", "content-type": "text/plain" });
    res.end(req.method + " " + req.url + " " + body + " " +
      req.headers["x-req"]);
  });
});
server.listen(0, "127.0.0.1", async () => {
  const port = server.address().port;
  console.log("address", JSON.stringify(
    [port > 0, server.address().address, server.address().family]));
  const resp = await fetch("http://127.0.0.1:" + port + "/x?q=1", {
    method: "POST", body: "body", headers: { "x-req": "yes" }
  });
  console.log("fetch", JSON.stringify(
    [resp.status, resp.headers.get("x-a"), await resp.text()]));
  const viaGet = await new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: "/y",
               headers: { "x-req": "get" } }, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => resolve([res.statusCode, data]));
    }).on("error", reject);
  });
  console.log("http.get", JSON.stringify(viaGet));
  server.close(() => console.log("closed", JSON.stringify(true)));
});
