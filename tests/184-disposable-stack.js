// DisposableStack / AsyncDisposableStack
let s = new DisposableStack(); let log = [];
s.defer(() => log.push(1)); s.defer(() => log.push(2));
s.adopt({ x: 1 }, o => log.push(o.x));
s.use({ [Symbol.dispose]() { log.push(3); } });
console.log(s.disposed); s.dispose(); console.log(log, s.disposed);
s.dispose(); console.log("again ok");
try { s.defer(() => {}); } catch (e) { console.log(e.name, e.message); }
let s2 = new DisposableStack(); let m = s2.move();
console.log(s2.disposed, m.disposed); m.dispose();
let s3 = new DisposableStack();
s3.defer(() => { throw new Error("a"); });
s3.defer(() => { throw new Error("b"); });
try { s3.dispose(); } catch (e) { console.log(e.name, e.error.message, e.suppressed.message); }
console.log(new DisposableStack().use(null), new DisposableStack().use(undefined));
try { new DisposableStack().use(5); } catch (e) { console.log(e.name, e.message); }
try { DisposableStack(); } catch (e) { console.log(e.name, e.message); }
console.log(Object.prototype.toString.call(new DisposableStack()));
let a = new AsyncDisposableStack();
a.defer(async () => console.log("async defer"));
a.use({ async [Symbol.asyncDispose]() { console.log("async use"); } });
a.disposeAsync().then(() => console.log("done", a.disposed));
