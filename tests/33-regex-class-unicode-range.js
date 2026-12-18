// Regex class ranges past ASCII (WPT next-60 A/B, 2026-12-18):
// [\udc00-\udfff] matched a literal '-', so testharness
// sanitize_unpaired_surrogates rewrote hyphens in subtest
// names to "U+2d".
console.log(/[\udc00-\udfff]/.test("-"), /[\udc00-\udfff]/.test("a"));
console.log(/[\ud800-\udbff]/.test("-"), /[^\ud800-\udbff]/.test("-"));
console.log(/[\u00e0-\u00ff]/.test("-"), /[\u00e0-\u00ff]/.test("é"));
console.log(/[\u0100-\u017f]/.test("-"), /[\u0100-\u017f]/.test("ā"));
console.log(/[a-z]/.test("-"), /[\u0061-\u007a]/.test("m"));
function sanitize(str) {
  return str.replace(
    /([\ud800-\udbff]+)(?![\udc00-\udfff])|(^|[^\ud800-\udbff])([\udc00-\udfff]+)/g,
    function(_, low, prefix, high) {
      var output = prefix || "";
      var string = low || high;
      for (var i = 0; i < string.length; i++)
        output += 'U+' + string[i].charCodeAt(0).toString(16);
      return output;
    });
}
console.log(sanitize("a-b-c"));
console.log(sanitize("plain name"));
console.log(sanitize("x\ud800y"));
console.log(sanitize("x\udc00y"));
