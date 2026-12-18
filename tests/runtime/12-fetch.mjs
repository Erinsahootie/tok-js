// fetch against the harness localhost server
import { ORIGIN } from "./_origin.mjs";

const hello = await fetch(ORIGIN + "/hello");
console.log(hello.status, hello.ok, await hello.text());
const json = await (await fetch(ORIGIN + "/json")).json();
console.log(json.answer, json.items.join("-"));
const echo = await fetch(ORIGIN + "/echo", {
  method: "POST", body: "ping-body", headers: { "x-test": "yes" }
});
console.log(await echo.text());
const put = await fetch(ORIGIN + "/echo", { method: "PUT", body: "put-body" });
console.log(await put.text());
const redirected = await fetch(ORIGIN + "/redirect");
console.log(redirected.status, redirected.redirected, await redirected.text());
const missing = await fetch(ORIGIN + "/status/404");
console.log(missing.status, missing.ok, await missing.text());
const headerRes = await fetch(ORIGIN + "/headers");
console.log(headerRes.headers.get("x-custom"),
  headerRes.headers.getSetCookie().length);
await headerRes.text();
const gz = await fetch(ORIGIN + "/gzip");
console.log(await gz.text());
// timer fires while a slow fetch is in flight
const order = [];
setTimeout(() => order.push("timer"), 0);
await fetch(ORIGIN + "/slow").then((r) => r.text())
  .then(() => order.push("fetch"));
console.log(order.join(","));
// abort
const controller = new AbortController();
const pending = fetch(ORIGIN + "/slow", { signal: controller.signal });
controller.abort();
try { await pending; console.log("no-throw"); }
catch (e) { console.log("aborted", e.name); }
try {
  await fetch(ORIGIN + "/hello", { signal: AbortSignal.abort() });
  console.log("no-throw");
} catch (e) { console.log("pre-aborted", e.name); }
// data: and blob: URLs
const data = await fetch("data:text/plain;base64,aGVsbG8=");
console.log(data.status, data.headers.get("content-type").startsWith("text/plain"), await data.text());
const objectUrl = URL.createObjectURL(new Blob(["blob-data"],
  { type: "text/plain" }));
const blobRes = await fetch(objectUrl);
console.log(await blobRes.text());
URL.revokeObjectURL(objectUrl);
try { await fetch(objectUrl); console.log("no-throw"); }
catch (e) { console.log("revoked", e.name); }
// streaming body read
const streamed = await fetch(ORIGIN + "/hello");
let streamedText = "";
for await (const chunk of streamed.body)
  streamedText += new TextDecoder().decode(chunk);
console.log("streamed", streamedText);
