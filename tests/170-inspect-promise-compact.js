// Round 170 (Node util.inspect): Promise settled state is
// shown without attaching handlers; compact=N keeps only
// subtrees of height <= N on one line.
const util = require("node:util");
console.log(util.inspect(Promise.resolve(1)));
console.log(util.inspect(Promise.resolve({ a: 1 })));
console.log(util.inspect(new Promise(() => {})));
const rejected = Promise.reject("why");
rejected.catch(() => {});
console.log(util.inspect(rejected));
class P extends Promise {}
console.log(util.inspect(P.resolve(2)));
const withExtra = Promise.resolve(1);
withExtra.extra = 5;
console.log(util.inspect(withExtra));
console.log(util.inspect({ p: Promise.resolve(1) }, { depth: 0 }));
console.log(util.inspect({ a: { b: { c: { d: { e: 1 } } } } },
  { depth: null }));
console.log(util.inspect({ a: { b: { c: 1 } } }, { depth: null }));
console.log(util.inspect([1, [2, [3, [4]]]], { depth: null }));
console.log(util.inspect({ a: { b: { c: { d: 1 } } } },
  { depth: null, compact: 1 }));
console.log(util.inspect({ a: { b: 1 } },
  { depth: null, compact: false }));
