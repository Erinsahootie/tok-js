// Error.stack / captureStackTrace / stackTraceLimit / isError.
// Stack text itself is engine-specific (locations, internal
// frames), so assertions normalise to header, frame names and
// line counts that Node and tok-js must agree on.
function head(e) { return e.stack.split("\n")[0]; }
function hasFrame(e, name) {
  return e.stack.split("\n").some(function (l) {
    return l.indexOf("at " + name + " ") >= 0 ||
           l.indexOf("at " + name + "(") >= 0 ||
           l === "    at " + name;
  });
}
function inner() { return new Error("boom"); }
function outer() { const e = inner(); return e; }
const e = outer();
console.log(typeof e.stack, head(e));
console.log(hasFrame(e, "inner"), hasFrame(e, "outer"));
console.log(Object.getOwnPropertyNames(e).join(","), Object.keys(e).length);
const d = Object.getOwnPropertyDescriptor(e, "stack");
console.log(d.enumerable, d.configurable);
e.stack = "custom";
console.log(e.stack);
console.log(delete e.stack, e.stack);

function thrower() { return null.x; }
try { thrower(); } catch (x) {
  console.log(x.name, typeof x.stack,
              head(x).indexOf("TypeError:") === 0,
              hasFrame(x, "thrower"));
}
try { notDefinedAnywhere(); } catch (x) {
  console.log(head(x));
}
try { eval("1+"); } catch (x) {
  console.log(x.name, typeof x.stack,
              head(x).indexOf("SyntaxError:") === 0);
}
console.log(head(new Error()), head(new TypeError()),
            head(new RangeError("r")));
console.log(Object.getOwnPropertyNames(
  new Error("x", { cause: 1 })).join(","));

class MyErr extends Error {}
function makeMy() { const m = new MyErr("sub"); return m; }
const m = makeMy();
console.log(head(m), m instanceof Error, hasFrame(m, "makeMy"));

const agg = new AggregateError([new Error("a")], "agg");
console.log(head(agg), agg.name,
            Object.getOwnPropertyNames(agg).join(","),
            Object.keys(agg).length, agg.errors.length);

console.log(Error.stackTraceLimit,
            typeof Error.captureStackTrace, typeof Error.isError);
console.log(Error.isError(e), Error.isError(m), Error.isError(agg),
            Error.isError({}), Error.isError(null),
            Error.isError(Object.create(Error.prototype)));

const o = { name: "Custom", message: "hi" };
function cap() { Error.captureStackTrace(o, cap); }
function capOuter() { cap(); }
capOuter();
console.log(head(o), hasFrame(o, "cap"), hasFrame(o, "capOuter"),
            Error.isError(o));
function notInStack() {}
const p = {};
Error.captureStackTrace(p, notInStack);
console.log(p.stack);
try { Error.captureStackTrace(42); } catch (x) {
  console.log(x.name);
}

function rec(n) {
  if (n === 0) return new Error("deep");
  const r = rec(n - 1);
  return r;
}
console.log(rec(30).stack.split("\n").length);
Error.stackTraceLimit = 3;
console.log(Error.stackTraceLimit, rec(30).stack.split("\n").length);
Error.stackTraceLimit = 0;
console.log(rec(5).stack.split("\n").length);
Error.stackTraceLimit = Infinity;
console.log(rec(5).stack.split("\n").length > 6);
Error.stackTraceLimit = "x";
console.log(new Error("nope").stack);
Error.stackTraceLimit = 10;
console.log(typeof new Error("back").stack);

const dom = new DOMException("m", "AbortError");
console.log(typeof dom.stack, head(dom), dom instanceof Error);
Promise.any([Promise.reject(new Error("no"))]).catch(function (x) {
  console.log(x.name, head(x), typeof x.stack,
              Object.getOwnPropertyNames(x).join(","));
});
