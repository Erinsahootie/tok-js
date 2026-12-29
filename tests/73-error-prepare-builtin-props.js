// Error.prepareStackTrace / stackTraceLimit own property,
// NativeError constructor [[Prototype]] === Error, and
// user-assigned own properties on builtin functions
// (Test262 built-ins/Error, built-ins/NativeError).
function p(l, f) {
  try { console.log(l, JSON.stringify(f())); }
  catch (e) { console.log(l, "ERR", e.name + ": " + e.message); }
}
p("Error own", () => Object.getOwnPropertyNames(Error).filter(k=>k!=="appendStackTrace"));
p("prepare desc", () =>
  Object.getOwnPropertyDescriptor(Error, "prepareStackTrace"));
p("limit desc", () =>
  Object.getOwnPropertyDescriptor(Error, "stackTraceLimit"));
p("prepare name/len", () =>
  [Error.prepareStackTrace.name, Error.prepareStackTrace.length]);
p("prepare default", () => Error.prepareStackTrace(new Error("q"), []));
p("keys Error", () => Object.keys(Error));
p("ownKeys Error", () => Reflect.ownKeys(Error).filter(k=>k!=="appendStackTrace"));
p("descs Error", () => Object.keys(Object.getOwnPropertyDescriptors(Error)).filter(k=>k!=="appendStackTrace"));
for (const C of [TypeError, RangeError, ReferenceError, SyntaxError,
                 EvalError, URIError, AggregateError, SuppressedError]) {
  p(C.name + " proto", () => Object.getPrototypeOf(C) === Error);
  p(C.name + " inherited", () =>
    [typeof C.captureStackTrace, typeof C.prepareStackTrace,
     C.stackTraceLimit]);
}
const origPrepare = Error.prepareStackTrace;
Error.prepareStackTrace = (e, frames) =>
  "PREP " + e.name + ": " + e.message + " frames>0=" + (frames.length > 0) +
  " first=" + (frames[0] && frames[0].getFunctionName());
function makeErr() { return new Error("boom"); }
p("custom prepare", () => makeErr().stack);
Error.prepareStackTrace = (e, frames) => frames.map(f =>
  [f.getFunctionName(), f.getFileName() !== null,
   typeof f.getLineNumber(), f.isNative(), f.isConstructor(),
   String(f).indexOf("(<anonymous>:") >= 0 ||
   String(f).indexOf(":") >= 0].join("/")).slice(0, 2);
p("frames shape", () => makeErr().stack);
Error.prepareStackTrace = () => { throw new RangeError("prep"); };
p("prepare throws", () => new Error("z").stack);
Error.prepareStackTrace = 42;
p("prepare nonfn", () => new Error("z").stack.split("\n")[0]);
delete Error.prepareStackTrace;
p("prepare deleted", () =>
  [typeof Error.prepareStackTrace, Object.getOwnPropertyNames(Error).filter(k=>k!=="appendStackTrace")]);
Error.prepareStackTrace = origPrepare;
p("prepare restored own", () => Object.getOwnPropertyNames(Error).filter(k=>k!=="appendStackTrace"));
delete Error.stackTraceLimit;
p("limit deleted", () =>
  [Error.stackTraceLimit, Object.getOwnPropertyNames(Error).filter(k=>k!=="appendStackTrace"),
   Object.keys(Error)]);
Error.stackTraceLimit = 10;
p("limit restored", () =>
  [Error.stackTraceLimit, Object.getOwnPropertyNames(Error).filter(k=>k!=="appendStackTrace")]);
// builtin own-property assignment (polyfill pattern)
const origIsArray = Array.isArray;
Array.isArray = 42;
p("assign static", () =>
  [Array.isArray, Object.getOwnPropertyNames(Array),
   Object.getOwnPropertyDescriptor(Array, "isArray")]);
Array.isArray = origIsArray;
p("restore static", () => Array.isArray([1]));
Array.foo = 7;
p("new builtin prop", () =>
  [Array.foo, Object.keys(Array), "foo" in Array,
   Array.hasOwnProperty("foo")]);
delete Array.foo;
p("delete builtin prop", () => [Array.foo, Object.keys(Array)]);
delete Array.isArray;
p("delete static", () =>
  [typeof Array.isArray, Object.getOwnPropertyNames(Array)]);
Array.isArray = origIsArray;
p("reassign static own", () => Object.getOwnPropertyNames(Array));
Object.defineProperty(Array, "bar", { value: 3 });
p("define builtin", () =>
  [Array.bar, Object.getOwnPropertyDescriptor(Array, "bar"),
   Object.keys(Array)]);
delete Array.bar;
Object.defineProperty(Error, "baz", {
  get() { return 9; }, enumerable: true, configurable: true });
p("define builtin getter", () => [Error.baz, Object.keys(Error)]);
delete Error.baz;
p("proto chain statics order", () =>
  [Object.getOwnPropertyNames(Object),
   Object.getOwnPropertyNames(Promise),
   Object.getOwnPropertyNames(Number)]);
