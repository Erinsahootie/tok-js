// URL / URLSearchParams
const u = new URL("https://user:pw@EXAMPLE.com:443/a/b/../c?x=1&y=2#frag");
console.log(u.href);
console.log(u.protocol, u.hostname, u.port, u.host, u.pathname,
  u.search, u.hash, u.username, u.password, u.origin);
const rel = new URL("../d?z=3", "https://example.com/a/b/c?x=1");
console.log(rel.href);
console.log(new URL("/abs", "https://example.com/a").href);
console.log(new URL("?q=1", "https://example.com/a?old=1").href);
console.log(new URL("#only", "https://example.com/a?x=1").href);
console.log(new URL("https://example.com:8080/").port,
  new URL("http://example.com/").origin);
console.log(new URL("file:///tmp/x.txt").href,
  new URL("file:///tmp/x.txt").origin);
const params = new URLSearchParams("a=1&a=2&b=hello+world&c=%7E");
console.log(params.get("a"), params.getAll("a").join("-"),
  params.get("b"), params.get("c"), params.has("a"), params.size);
params.append("d", "x y");
params.set("a", "9");
params.delete("b");
console.log(params.toString());
const live = new URL("https://example.com/?a=1");
live.searchParams.set("b", "2");
console.log(live.href, live.search);
live.search = "?c=3";
console.log(live.searchParams.get("c"), live.searchParams.has("a"));
live.pathname = "/new path";
console.log(live.pathname);
live.hash = "section";
console.log(live.hash, live.href.endsWith("#section"));
console.log(URL.canParse("https://example.com"), URL.canParse("::nope"),
  URL.parse("https://example.com/x").pathname, URL.parse("::nope"));
try { new URL("not a url"); console.log("no-throw"); }
catch (e) { console.log("invalid", e.name); }
console.log([...new URLSearchParams("x=1&y=2").entries()]
  .map((p) => p.join("=")).join(","));
console.log(new URLSearchParams([["k", "v v"]]).toString(),
  new URLSearchParams({ q: "1" }).toString());
const sorted = new URLSearchParams("b=2&a=1&b=1");
sorted.sort();
console.log(sorted.toString());
console.log(u instanceof URL, Object.prototype.toString.call(u),
  u.toJSON() === u.href);
