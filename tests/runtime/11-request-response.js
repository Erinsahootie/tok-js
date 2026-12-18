// Request / Response body handling
async function main() {
  const req = new Request("https://example.com/path", {
    method: "post",
    headers: { "x-a": "1" },
    body: "payload"
  });
  console.log(req.url, req.method, req.headers.get("x-a"),
    req.bodyUsed);
  console.log(await req.text(), req.bodyUsed);
  try { await req.text(); console.log("no-throw"); }
  catch (e) { console.log("body-used", e.name); }
  const jsonReq = new Request("https://example.com", {
    method: "POST", body: JSON.stringify({ n: 1 }),
    headers: { "content-type": "application/json" }
  });
  console.log((await jsonReq.clone().json()).n, await jsonReq.text());

  const res = new Response(JSON.stringify({ ok: true }), {
    status: 201, statusText: "Created",
    headers: { "content-type": "application/json" }
  });
  console.log(res.status, res.statusText, res.ok, res.url === "",
    res.redirected, res.type);
  console.log((await res.clone().json()).ok, await res.text());
  const notFound = new Response("missing", { status: 404 });
  console.log(notFound.ok, await notFound.text());
  const jsonRes = Response.json({ a: [1, 2] }, { status: 202 });
  console.log(jsonRes.status,
    jsonRes.headers.get("content-type").startsWith("application/json"),
    (await jsonRes.json()).a.join("-"));
  const redirect = Response.redirect("https://example.com/there");
  console.log(redirect.status, redirect.headers.get("location"));
  const errorRes = Response.error();
  console.log(errorRes.status, errorRes.type, errorRes.ok);
  try { new Response("x", { status: 199 }); console.log("no-throw"); }
  catch (e) { console.log("status-range", e.name); }
  const form = new FormData();
  form.append("field", "value");
  form.append("file", new File(["abc"], "a.txt", { type: "text/plain" }));
  const formRes = new Response(form);
  console.log(formRes.headers.get("content-type")
    .startsWith("multipart/form-data; boundary="));
  const parsed = await formRes.formData();
  console.log(parsed.get("field"), parsed.get("file").name,
    parsed.get("file").size, await parsed.get("file").text());
  const urlEncoded = new Response(new URLSearchParams("a=1&b=two"));
  console.log(urlEncoded.headers.get("content-type"));
  const parsedParams = await urlEncoded.formData();
  console.log(parsedParams.get("a"), parsedParams.get("b"));
  const blobRes = new Response(new Blob(["blobby"], { type: "text/plain" }));
  const gotBlob = await blobRes.blob();
  console.log(gotBlob.size, gotBlob.type.startsWith("text/plain"), await gotBlob.text());
  console.log(req.signal instanceof AbortSignal,
    Object.prototype.toString.call(res));
}
main();
