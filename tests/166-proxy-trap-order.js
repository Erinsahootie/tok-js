// Round 166 (Test262 Proxy): Object.keys/values/entries and
// Object.assign interleave descriptor and get traps per key.
function make(log) {
  return new Proxy({ a: 1, b: 2 }, {
    ownKeys: () => { log.push("ownKeys"); return ["b", "a"]; },
    getOwnPropertyDescriptor: (t, k) => {
      log.push("desc:" + k);
      return Object.getOwnPropertyDescriptor(t, k);
    },
    get: (t, k) => { log.push("get:" + k); return t[k]; }
  });
}
let log = [];
console.log(JSON.stringify(Object.entries(make(log))), log.join(","));
log = [];
console.log(JSON.stringify(Object.values(make(log))), log.join(","));
log = [];
console.log(JSON.stringify(Object.keys(make(log))), log.join(","));
log = [];
console.log(JSON.stringify(Object.assign({}, make(log))), log.join(","));
log = [];
const sym = Symbol("s");
const p = new Proxy({ a: 1, [sym]: 2 }, {
  ownKeys: () => { log.push("ownKeys"); return ["a", sym]; },
  getOwnPropertyDescriptor: (t, k) => {
    log.push("desc:" + String(k));
    return Object.getOwnPropertyDescriptor(t, k);
  },
  get: (t, k) => { log.push("get:" + String(k)); return t[k]; }
});
console.log(JSON.stringify(Object.entries(p)), log.join(","));
log = [];
console.log(JSON.stringify(Object.assign({}, p)), log.join(","));
