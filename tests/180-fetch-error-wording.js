// Round 180 (Node/undici fetch): invalid URL wording with
// cause; network failure is TypeError fetch failed with a
// non-empty cause message.
(async () => {
  try { await fetch("not a url"); } catch (e) {
    console.log("invalid", e.name, e.message,
      e.cause && e.cause.name, e.cause && e.cause.message);
  }
  const res = await fetch("data:text/plain,hello");
  console.log("data", res.status, await res.text());
})();
