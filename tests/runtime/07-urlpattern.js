// URLPattern
const route = new URLPattern({ pathname: "/users/:id" });
console.log(route.test("https://example.com/users/42"),
  route.test("https://example.com/posts/42"));
console.log(JSON.stringify(route.exec("https://example.com/users/42").pathname.groups));
const host = new URLPattern("https://*.example.com/*");
console.log(host.test("https://api.example.com/v1/items"),
  JSON.stringify(host.exec("https://api.example.com/v1/items").hostname.groups),
  JSON.stringify(host.exec("https://api.example.com/v1/items").pathname.groups));
const proto = new URLPattern({ protocol: "https", hostname: "example.com" });
console.log(proto.test("https://example.com/anything"),
  proto.test("http://example.com/"));
console.log(route.exec("https://example.com/nope"));
console.log(typeof URLPattern, route instanceof URLPattern,
  route.pathname);
