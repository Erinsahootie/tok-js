// crossOriginIsolated / isSecureContext globals (browser
// surface; absent in Node, boolean where present).
console.log(globalThis.crossOriginIsolated === undefined ||
    globalThis.crossOriginIsolated === false,
  globalThis.isSecureContext === undefined ||
    globalThis.isSecureContext === true);
console.log(globalThis.self === undefined ||
    globalThis.self === globalThis,
  typeof globalThis.addEventListener === "undefined" ||
    typeof globalThis.addEventListener === "function");
