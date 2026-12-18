// Honest stubs: TypeError / NotSupportedError, never silent
async function main() {
  try {
    await crypto.subtle.encrypt({ name: "AES-GCM" }, null, new Uint8Array(1));
    console.log("no-throw");
  } catch (e) { console.log("subtle-encrypt", e.name); }
  try {
    crypto.getRandomValues(new Uint8Array(65537));
    console.log("no-throw");
  } catch (e) { console.log("quota", e.name); }
  try {
    new Request("https://example.com", { method: "GET", body: "x" });
    console.log("no-throw");
  } catch (e) { console.log("get-body", e.name); }
  try {
    await fetch("file:///etc/hostname");
    console.log("no-throw");
  } catch (e) { console.log("file-scheme", e.name); }
  try {
    new ReadableStream({ type: "bytes" });
    console.log("no-throw");
  } catch (e) { console.log("byte-stream", e.name); }
}
main();
