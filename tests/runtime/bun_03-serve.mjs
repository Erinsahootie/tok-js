// Bun.serve on localhost (differential vs Bun 1.4.4)
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/echo") {
      return req.text().then((body) =>
        new Response(req.method + ":" + body + ":" +
          req.headers.get("x-q"), { headers: { "x-a": "1" } }));
    }
    if (url.pathname === "/json") return Response.json({ ok: true });
    if (url.pathname === "/status")
      return new Response("teapot", { status: 418 });
    return new Response("hi " + url.pathname);
  }
});
console.log("server", server.port > 0, server.hostname,
  String(server.url).startsWith("http://127.0.0.1:"),
  typeof server.stop, typeof server.reload,
  server.pendingRequests, server.pendingWebSockets);
let r = await fetch(server.url + "abc");
console.log("get", r.status, await r.text());
r = await fetch(server.url + "echo", {
  method: "POST", body: "payload", headers: { "x-q": "z" }
});
console.log("echo", r.status, await r.text(), r.headers.get("x-a"));
r = await fetch(server.url + "json");
console.log("json", r.status, (await r.json()).ok);
r = await fetch(server.url + "status");
console.log("status", r.status, await r.text());
await server.stop();
console.log("stopped", true);
// routes shape
const routed = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  routes: {
    "/hello": new Response("route-hello"),
    "/fn": () => new Response("route-fn"),
    "/methods": { GET: () => new Response("route-get") }
  }
});
r = await fetch(routed.url + "hello");
console.log("route", r.status, await r.text());
r = await fetch(routed.url + "fn");
console.log("route-fn", r.status, await r.text());
r = await fetch(routed.url + "methods");
console.log("route-method", r.status, await r.text());
r = await fetch(routed.url + "missing");
console.log("route-404", r.status);
await routed.stop(true);
console.log("routed-stopped", true);
