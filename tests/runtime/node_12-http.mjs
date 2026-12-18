// http client via fetch shim against the harness server
import http from "node:http";
import { ORIGIN } from "./_origin.mjs";
function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => resolve({
        status: res.statusCode, data,
        contentType: res.headers["content-type"]
      }));
    }).on("error", reject);
  });
}
const hello = await get(ORIGIN + "/hello");
console.log("http-get", hello.status, hello.data, hello.contentType);
const missing = await get(ORIGIN + "/status/404");
console.log("http-404", missing.status, missing.data);
console.log("http-shape", http.STATUS_CODES[200],
  http.METHODS.includes("GET"));
console.log("http-server-type", typeof http.createServer);
