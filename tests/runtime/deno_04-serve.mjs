// Deno.serve on localhost (differential vs Deno)
let listenAddr = null;
const server = Deno.serve({
  port: 0,
  hostname: "127.0.0.1",
  onListen: (addr) => { listenAddr = addr; }
}, async (req, info) => {
  const url = new URL(req.url);
  if (url.pathname === "/echo") {
    return new Response(req.method + ":" + (await req.text()) +
      ":" + info.remoteAddr.hostname);
  }
  return new Response("hi " + url.pathname);
});
console.log("addr", server.addr.hostname, server.addr.port > 0,
  server.addr.transport, listenAddr.hostname,
  listenAddr.port === server.addr.port);
console.log("server-shape", typeof server.shutdown,
  typeof server.finished.then, typeof server.ref,
  typeof server.unref);
let r = await fetch("http://127.0.0.1:" + server.addr.port + "/abc");
console.log("get", r.status, await r.text());
r = await fetch("http://127.0.0.1:" + server.addr.port + "/echo",
  { method: "POST", body: "payload" });
console.log("echo", r.status, await r.text());
await server.shutdown();
await server.finished;
console.log("shutdown", true);
// options.handler + AbortSignal shape
const ac = new AbortController();
const server2 = Deno.serve({
  port: 0,
  hostname: "127.0.0.1",
  signal: ac.signal,
  onListen: () => {},
  handler: () => new Response("handler-form")
});
r = await fetch("http://127.0.0.1:" + server2.addr.port + "/");
console.log("handler-form", r.status, await r.text());
ac.abort();
await server2.finished;
console.log("abort-finished", true);
