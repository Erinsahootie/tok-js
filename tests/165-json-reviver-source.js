// Round 165 (ES2025 JSON.parse reviver context): third
// argument carries the primitive source text.
function collect(text) {
  const seen = [];
  const out = JSON.parse(text, function (k, v, ctx) {
    seen.push([k, ctx && ctx.source, ctx ? "source" in ctx : null]);
    return v;
  });
  return [out, seen];
}
console.log(JSON.stringify(collect(
  '{"a":1.50,"b":"x\\u0041","c":true,"d":null,"e":[1e2],"f":{"g":2}}')));
console.log(JSON.stringify(collect("1.50")));
console.log(JSON.stringify(collect('"hi"')));
console.log(JSON.stringify(collect("[true,false]")));
console.log(JSON.stringify(JSON.parse('{"a":1,"b":2}', (k, v, ctx) => {
  if (k === "a") {
    const inner = [];
    JSON.parse('{"x":2.50}', (k2, v2, c2) => {
      inner.push([k2, c2 && c2.source]);
      return v2;
    });
    console.log("inner", JSON.stringify(inner));
  }
  if (k) console.log("outer", k, ctx && ctx.source);
  return v;
})));
console.log(JSON.stringify(JSON.parse('{"a":1,"a":2.50}',
  (k, v, ctx) => k === "a" ? [v, ctx.source] : v)));
