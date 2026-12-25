// Round 135 (Test262 built-ins/Promise): subclassing and
// Symbol.species -- resolve/reject/all/race/then/catch/
// finally on a subclass return subclass instances, and the
// executor resolve/reject functions work when detached.
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
class Sub extends Promise {}
t("subclass resolve", () => {
  const p = Sub.resolve(42);
  p.then(v => console.log("sub-resolve-value", v));
  return [p instanceof Sub, p instanceof Promise,
          p.constructor.name];
});
t("subclass reject", () => {
  const p = Sub.reject(new Error("x"));
  p.catch(e => console.log("sub-reject-value", e.message));
  return p instanceof Sub;
});
t("subclass then", () => {
  const p = Sub.resolve(1).then(v => v + 1);
  p.then(v => console.log("sub-then-value", v));
  return [p instanceof Sub, p.constructor.name];
});
t("subclass catch", () => {
  const p = Sub.reject(new Error("x")).catch(() => 7);
  p.then(v => console.log("sub-catch-value", v));
  return p instanceof Sub;
});
t("subclass finally", () => {
  const p = Sub.resolve(1).finally(() => {});
  return p instanceof Sub;
});
t("subclass all", () => {
  const p = Sub.all([Promise.resolve(1), 2]);
  p.then(v => console.log("sub-all-value", v.join(",")));
  return p instanceof Sub;
});
t("subclass race", () => Sub.race([Promise.resolve(1)]) instanceof Sub);
t("subclass allSettled", () =>
  Sub.allSettled([Promise.resolve(1)]) instanceof Sub);
t("subclass any", () => Sub.any([Promise.resolve(1)]) instanceof Sub);
t("subclass constructor executor", () => {
  const p = new Sub((resolve) => resolve(9));
  p.then(v => console.log("sub-ctor-value", v));
  return p instanceof Sub;
});
t("species override", () => {
  class S extends Promise {
    static get [Symbol.species]() { return Promise; }
  }
  const p = S.resolve(1).then(v => v);
  return [p instanceof S, p instanceof Promise, p.constructor.name];
});
t("species descriptor", () => {
  const d = Object.getOwnPropertyDescriptor(Promise, Symbol.species);
  return [typeof d.get, d.set, d.enumerable, d.configurable,
          Promise[Symbol.species] === Promise,
          Sub[Symbol.species] === Sub];
});
t("resolve same subclass promise", () => {
  const p = Sub.resolve(1);
  return Sub.resolve(p) === p;
});
t("resolve plain promise in subclass", () => {
  const p = Promise.resolve(1);
  const q = Sub.resolve(p);
  q.then(v => console.log("sub-wrap-value", v));
  return [q === p, q instanceof Sub];
});
t("detached resolve", () => {
  let resolveFn;
  const p = new Promise((resolve) => { resolveFn = resolve; });
  const detached = resolveFn;
  detached(42);
  p.then(v => console.log("detached-resolve", v));
  return typeof detached;
});
t("executor non-function", () => new Promise(42));
t("executor missing", () => new Promise());
t("then species getter throws", () => {
  class S extends Promise {
    static get [Symbol.species]() { throw new Error("boom"); }
  }
  return S.resolve(1).then(v => v);
});
t("withResolvers subclass", () => {
  const { promise, resolve } = Sub.withResolvers();
  resolve(5);
  promise.then(v => console.log("sub-wr-value", v));
  return promise instanceof Sub;
});
t("try subclass", () => {
  const p = Sub.try(() => 3);
  p.then(v => console.log("sub-try-value", v));
  return p instanceof Sub;
});
t("async function returns plain promise", () => {
  const p = (async () => 1)();
  return [p instanceof Promise, p.constructor.name];
});
