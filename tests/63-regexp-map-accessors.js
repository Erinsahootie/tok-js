// RegExp.prototype source/flags/flag accessors, Map/Set size
// accessor, Array/String prototype length (Test262 descriptors).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
let r = /a+b/gimsuy;
t("source", () => r.source);
t("flags", () => r.flags);
t("bools", () => [r.global, r.ignoreCase, r.multiline, r.dotAll, r.unicode, r.sticky, r.hasIndices, r.unicodeSets]);
t("proto source", () => RegExp.prototype.source);
t("proto flags", () => RegExp.prototype.flags);
t("proto global", () => RegExp.prototype.global);
t("desc source", () => { let d = Object.getOwnPropertyDescriptor(RegExp.prototype, "source"); return [typeof d.get, d.get.name, d.set, d.enumerable, d.configurable]; });
t("desc flags", () => { let d = Object.getOwnPropertyDescriptor(RegExp.prototype, "flags"); return [d.get.name, d.enumerable, d.configurable]; });
t("flags generic", () => Object.getOwnPropertyDescriptor(RegExp.prototype, "flags").get.call({global: true, ignoreCase: true, sticky: 1}));
t("source non-regexp", () => Object.getOwnPropertyDescriptor(RegExp.prototype, "source").get.call({}));
t("global non-regexp", () => Object.getOwnPropertyDescriptor(RegExp.prototype, "global").get.call({}));
t("re keys", () => Object.keys(RegExp.prototype));
t("map size", () => new Map([[1, 2], [3, 4]]).size);
t("set size", () => new Set([1, 2, 2]).size);
t("desc map size", () => { let d = Object.getOwnPropertyDescriptor(Map.prototype, "size"); return [typeof d.get, d.get.name, d.set, d.enumerable, d.configurable]; });
t("size incompatible", () => Object.getOwnPropertyDescriptor(Map.prototype, "size").get.call({}));
t("set size on map", () => Object.getOwnPropertyDescriptor(Set.prototype, "size").get.call(new Map()));
t("array proto length", () => Array.prototype.length);
t("string proto length", () => String.prototype.length);
t("array length still", () => [1, 2, 3].length);
t("string length still", () => "hello".length);
t("desc array length", () => { let d = Object.getOwnPropertyDescriptor(Array.prototype, "length"); return [d.value, d.writable, d.enumerable, d.configurable]; });
console.log("done");
