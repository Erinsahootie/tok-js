// self / reportError / onerror / host leak check
console.log(self === globalThis, typeof __tokHost);
console.log(typeof reportError, globalThis.onerror === null,
  globalThis.onunhandledrejection === null,
  globalThis.onrejectionhandled === null);
let reported = null;
globalThis.onerror = (e) => {
  reported = e.message;
  e.preventDefault();
};
reportError(new Error("reported-one"));
console.log("reported", reported);
console.log(typeof setTimeout(() => {}, 1000));
clearTimeout(setTimeout(() => {}, 1000));
console.log(navigator.userAgent);
