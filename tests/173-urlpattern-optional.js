// Round 173 (URLPattern): /:name? and /:name* make the
// preceding slash optional; /:name+ spans segments.
for (const pat of ["/a/:b?", "/a/:b*", "/a/:b+", "/:a?/c"]) {
  const p = new URLPattern({ pathname: pat });
  console.log(pat,
    ["/a", "/a/x", "/a/x/y", "/c", "/x/c"]
      .map(x => p.test("https://ex.com" + x)).join(","));
}
const p = new URLPattern({ pathname: "/a/:b?" });
console.log(JSON.stringify(p.exec("https://ex.com/a").pathname.groups));
console.log(JSON.stringify(p.exec("https://ex.com/a/x").pathname.groups));
const star = new URLPattern({ pathname: "/a/:b*" });
console.log(JSON.stringify(
  star.exec("https://ex.com/a/x/y").pathname.groups));
