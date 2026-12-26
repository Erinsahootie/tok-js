// Round 171 (Node legacy url.format): object form assembles
// protocol/host/path/query/hash like Node.
const url = require("node:url");
const cases = [
  { protocol: "https:", hostname: "ex.com", pathname: "/p",
    query: { a: 1 } },
  { protocol: "https:", host: "ex.com:8080", pathname: "p",
    search: "?x=1", hash: "#h" },
  { hostname: "ex.com", pathname: "/p" },
  { protocol: "mailto:", pathname: "a@b.com" },
  { protocol: "https:", slashes: false, hostname: "ex.com",
    pathname: "/p" },
  { protocol: "https", hostname: "ex.com", auth: "u:p",
    pathname: "/p", hash: "h" },
  { pathname: "/p", query: "a=1" },
  { protocol: "https:", hostname: "ex.com", port: 8080,
    pathname: "/p", query: { a: [1, 2], b: "x y" } }
];
for (const c of cases) console.log(url.format(c));
console.log(url.format(new URL("https://ex.com/p")));
console.log(url.format("https://ex.com/p"));
