// URLPattern hasRegExpGroups + port defaulting.
console.log(new URLPattern({ pathname: "/a/:id" }).hasRegExpGroups,
  new URLPattern({ pathname: "/a/(\\d+)" }).hasRegExpGroups,
  new URLPattern("https://example.test/a").hasRegExpGroups);
console.log(JSON.stringify(new URLPattern("https://example.test/a").port),
  JSON.stringify(new URLPattern({ pathname: "/a" }).port),
  JSON.stringify(new URLPattern("https://example.test:8080/a").port));
console.log(Object.keys(URLPattern.prototype).sort().join(","));
