// Promise: executor, then/catch/finally, combinators, microtask ordering
console.log("sync1");
Promise.resolve(42).then(v => console.log("then", v));
console.log("sync2");
new Promise((resolve, reject) => { console.log("executor"); resolve(1); reject(2); resolve(3); })
  .then(v => console.log("executor-result", v));
new Promise(() => { throw new Error("exec-throw"); })
  .catch(e => console.log("exec-caught", e.message));
Promise.reject("nope").then(
  v => console.log("should-not", v),
  e => console.log("rejected-handler", e));
Promise.reject(7).catch(e => e + 1).then(v => console.log("catch-chain", v));
Promise.resolve(1)
  .then(v => { console.log("chain-a", v); return v + 1; })
  .then(v => { console.log("chain-b", v); throw "chain-err"; })
  .then(v => console.log("should-skip", v))
  .catch(e => { console.log("chain-caught", e); return 99; })
  .then(v => console.log("chain-after", v));
Promise.resolve(5).then().then(v => console.log("passthrough", v));
Promise.reject(6).then().catch(e => console.log("reject-passthrough", e));
Promise.resolve(1).then(v => Promise.resolve(v + 10)).then(v => console.log("adopt", v));
Promise.resolve(1).then(v => Promise.reject("adopt-reject")).catch(e => console.log("adopt-caught", e));
const thenable = { then(res) { console.log("thenable-then"); res(9); } };
Promise.resolve(thenable).then(v => console.log("thenable-got", v));
Promise.resolve().then(() => console.log("plain-micro"));
Promise.resolve("fin").finally(() => console.log("finally1")).then(v => console.log("finally-value", v));
Promise.reject("fin-err").finally(() => console.log("finally2")).catch(e => console.log("finally-reason", e));
Promise.resolve(1).finally(() => { throw "fin-throw"; }).catch(e => console.log("finally-thrown", e));
Promise.resolve(1).finally(() => Promise.reject("fin-reject")).catch(e => console.log("finally-rejected", e));
Promise.resolve(2).finally(() => Promise.resolve(3)).then(v => console.log("finally-keeps", v));
Promise.all([Promise.resolve(1), 2, Promise.resolve(3)]).then(v => console.log("all", v));
Promise.all([]).then(v => console.log("all-empty", v));
Promise.all([Promise.resolve(1), Promise.reject("all-err"), 3])
  .then(v => console.log("all-should-not", v), e => console.log("all-rejected", e));
Promise.all("ab").then(v => console.log("all-string", v));
Promise.all(5).catch(e => console.log("all-noniterable", e.name));
Promise.race([Promise.resolve("fast"), new Promise(() => {})]).then(v => console.log("race", v));
Promise.race([Promise.reject("race-err"), Promise.resolve("slow")]).catch(e => console.log("race-rejected", e));
Promise.allSettled([Promise.resolve(1), Promise.reject("bad"), 3])
  .then(v => console.log("settled", v.map(s => s.status + ":" + (s.value !== undefined ? s.value : s.reason)).join(",")));
Promise.allSettled([]).then(v => console.log("settled-empty", v));
Promise.any([Promise.reject("e1"), Promise.resolve("any-win")]).then(v => console.log("any", v));
Promise.any([Promise.reject("e1"), Promise.reject("e2")])
  .catch(e => console.log("any-all-rejected", e.name, e.errors.join(",")));
Promise.any([]).catch(e => console.log("any-empty", e.name, e.errors.length));
const p1 = Promise.resolve(1);
console.log("resolve-identity", Promise.resolve(p1) === p1, p1 instanceof Promise, typeof Promise, Promise.name);
console.log("inspect", Promise.resolve(42), new Promise(() => {}));
const pr = Promise.reject(7);
console.log("inspect-rejected", pr);
pr.catch(() => {});
try { Promise(() => {}); } catch (e) { console.log("no-new", e.name); }
try { new Promise(5); } catch (e) { console.log("bad-executor", e.name); }
try { Promise.prototype.then.call({}, () => {}); } catch (e) { console.log("bad-this", e.name); }
let resolveLater;
const pending = new Promise(res => { resolveLater = res; });
pending.then(v => console.log("later", v));
console.log("sync-end");
resolveLater("done");
Promise.resolve().then(() => console.log("micro-after-later"));
