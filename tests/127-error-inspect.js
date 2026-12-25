// Error inspect (Node formatError): console.log and
// util.inspect print the stack verbatim (fixed here so the
// differential is exact), own enumerable props plus
// non-enumerable [cause]/[errors] in a trailing block, and
// a multiline Error forces multiline parents. A bare Error
// shows its stack at any depth; one with printable props
// counts as an object for the depth limit ([Error]).
// InstallErrorCause: cause present even when undefined,
// in subclasses and AggregateError too.
const u = require("util");
function fixed(e, stack) { e.stack = stack; return e; }
let e = fixed(new TypeError("bad"),
              "TypeError: bad\n    at foo (x.js:1:1)");
e.code = "X"; e.detail = { a: 1 };
console.log(u.inspect(e));
console.log(e);
console.log(fixed(new Error("x", { cause: "why" }),
                  "Error: x\n    at foo (x.js:1:1)"));
console.log(u.inspect(fixed(
  new Error("x", { cause: fixed(new Error("y"),
                                "Error: y\n    at bar (y.js:2:2)") }),
  "Error: x\n    at foo (x.js:1:1)")));
console.log(u.inspect(fixed(
  new AggregateError(
    [fixed(new Error("a"), "Error: a\n    at a (a.js:1:1)"), "b"],
    "many"),
  "AggregateError: many\n    at foo (x.js:1:1)")));
let en = fixed(new Error("boom"), "Error: boom\n    at foo (x.js:1:1)");
console.log({ e: en });
console.log([en, 1]);
console.log(new Map([["k", en]]));
let p = Promise.reject(en); p.catch(() => {});
console.log(p);
class MyError extends Error {}
console.log(u.inspect(fixed(new MyError("mine"),
                            "Error: mine\n    at foo (x.js:1:1)")));
let ec = fixed(new Error("boom"), "Error: boom");
ec.self = ec;
console.log(u.inspect(ec));
let ens = new Error("boom"); delete ens.stack;
console.log(u.inspect(ens));
console.log(u.inspect(fixed(new Error(""), "Error\n    at f")));
console.log(u.inspect({ e: en }, { depth: 0 }));
let ep = fixed(new Error("boom"), "Error: boom\n    at f");
ep.code = "X";
console.log(u.inspect({ e: ep }, { depth: 0 }));
console.log(u.inspect(ep, { depth: 0 }));
console.log(u.inspect(ep, { showHidden: true }));
console.log(u.format("%o", en));
console.log(u.format("%s", en));
class Sub extends Error {}
for (const [label, err] of [
  ["plain", new Error("m", { cause: undefined })],
  ["sub", new Sub("m", { cause: "c" })],
  ["agg", new AggregateError([1], "m", { cause: "c" })],
]) console.log(label, "cause" in err, err.cause);
console.log(u.inspect(fixed(new Error("m", { cause: undefined }),
                            "Error: m\n    at f")));
