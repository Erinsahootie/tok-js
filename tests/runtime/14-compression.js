// CompressionStream / DecompressionStream round-trips
async function roundTrip(format, text) {
  const compressed = new Blob([text]).stream()
    .pipeThrough(new CompressionStream(format));
  const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
  const restored = new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream(format));
  const out = await new Response(restored).text();
  console.log(format, out === text, bytes.length > 0,
    bytes instanceof Uint8Array);
  return bytes;
}
async function main() {
  const text = "hello compression hello compression hello";
  const gz = await roundTrip("gzip", text);
  console.log("gzip-magic", gz[0] === 0x1f && gz[1] === 0x8b);
  await roundTrip("deflate", text);
  await roundTrip("deflate-raw", text);
  try { new CompressionStream("bogus"); console.log("no-throw"); }
  catch (e) { console.log("format-err", e.name); }
  const bad = new Blob([new Uint8Array([1, 2, 3])]).stream()
    .pipeThrough(new DecompressionStream("gzip"));
  try {
    await new Response(bad).text();
    console.log("no-throw");
  } catch (e) { console.log("bad-data", e.name); }
}
main();
