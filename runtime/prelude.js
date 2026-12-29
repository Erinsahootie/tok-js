// tok-js CLI runtime prelude (RT1, 2026-12-18).
//
// The WinterTC / ECMA-429 core for the tok-js CLI: timers +
// event loop, console, typed arrays, URL, fetch, streams,
// crypto, channels -- everything the bare engine does not
// provide. Installed by cli.tok before user code; the host
// bridge (__tokHost ops 9000..9099, see jit_shim.c) is captured
// in this closure and the global deleted, so user scripts
// cannot reach host ops directly. Pluto has its own prelude
// (dom_prelude.js) over the same bridge shape; this file is
// the CLI host's family, shared in shape, not in code, because
// the CLI has no document/window and Pluto must not gain
// Node-ish powers in page scope.
//
// Security: the CLI is a local runtime. fetch/network are host
// powers by design; there is no sandbox claim. Unsupported
// surface throws honest TypeError / NotSupportedError instead
// of silently no-oping.
//
// RT4 (2026-12-18): runtime/node_compat.js is spliced into
// this closure by scripts/gen_runtime_prelude.py at the marker
// before the install-globals section, so Node compat shares
// host/timers/typed-arrays/inspect without a second bridge.
// CLI only: Pluto's prelude never includes it, so page realms
// gain no process/Buffer/require globals.
//
// Event loop: cli.tok calls __tokLoopStep() once per macrotask
// (handle-captured before user code runs); the engine drains
// microtasks between steps. A step runs one due timer /
// channel message / fetch completion, or sleeps in the host
// until the next deadline. Returns 0 = no work left,
// 1 = work done or pending, 2 = uncaught task error (already
// reported to stderr).
(function () {
  "use strict";
  var host = globalThis.__tokHost;
  if (typeof host !== "function") return;
  delete globalThis.__tokHost;
  var legacyClearFn = globalThis.__tokLegacyClear;
  delete globalThis.__tokLegacyClear;
  var queueNextTickFn = globalThis.__tokQueueNextTick;
  delete globalThis.__tokQueueNextTick;
  var isProxyFn = globalThis.__tokIsProxy;
  delete globalThis.__tokIsProxy;
  var promiseStateFn = globalThis.__tokPromiseState;
  delete globalThis.__tokPromiseState;

  // Engine gaps polyfilled (standard builtins the bare engine
  // lacks; user code gets them too).
  function sameValue(a, b) {
    if (a === b) return a !== 0 || 1 / a === 1 / b;
    return a !== a && b !== b;
  }
  function fround32(x) {
    var bytes = [0, 0, 0, 0];
    writeFloat(bytes, 0, Number(x), 4, true);
    return readFloat(bytes, 0, 4, true);
  }
  try {
    if (typeof Object.is !== "function")
      Object.defineProperty(Object, "is", { value: function (a, b) {
      if (a === b) return a !== 0 || 1 / a === 1 / b;
      return a !== a && b !== b;
      }, writable: true, configurable: true });
  } catch (e) { /* locked by engine; internal code uses sameValue */ }
  try { if (typeof Array.of !== "function") {
    Object.defineProperty(Array, "of", { value: function () { return [].slice.call(arguments); }, writable: true, configurable: true });
  } } catch (e) {}
  try { if (typeof Math.log2 !== "function") {
    Object.defineProperty(Math, "log2", { value: function (x) { return Math.log(x) / Math.LN2; }, writable: true, configurable: true });
  } } catch (e) {}
  try { if (typeof Math.log10 !== "function") {
    Object.defineProperty(Math, "log10", { value: function (x) { return Math.log(x) / Math.LN10; }, writable: true, configurable: true });
  } } catch (e) {}
  try { if (typeof Math.fround !== "function") {
    Object.defineProperty(Math, "fround", { value: function (x) {
      var bytes = [0, 0, 0, 0];
      writeFloat(bytes, 0, Number(x), 4, true);
      return readFloat(bytes, 0, 4, true);
    }, writable: true, configurable: true });
  } } catch (e) {}

  var VERSION = "0.8.0";
  var engineConsole = globalThis.console;

  // ---- small utilities ----
  function defGlobal(name, value, enumerable) {
    if (typeof value === "function" &&
        (value.name === "" || value.name === name + "Fn")) {
      try {
        Object.defineProperty(value, "name",
          { value: name, configurable: true });
      } catch (e) {}
    }
    Object.defineProperty(globalThis, name, {
      value: value, writable: true, configurable: true,
      enumerable: !!enumerable
    });
  }
  function defMethod(obj, name, fn) {
    if (typeof fn === "function" && fn.name === "") {
      try {
        Object.defineProperty(fn, "name", {
          value: typeof name === "string" ? name
            : "[" + String(name) + "]",
          configurable: true
        });
      } catch (e) {}
    }
    Object.defineProperty(obj, name, {
      value: fn, writable: true, configurable: true, enumerable: false
    });
  }
  function defGetter(obj, name, get) {
    if (typeof get === "function" && get.name === "") {
      try {
        Object.defineProperty(get, "name", {
          value: "get " + (typeof name === "string" ? name
            : "[" + String(name) + "]"),
          configurable: true
        });
      } catch (e) {}
    }
    Object.defineProperty(obj, name, {
      get: get, configurable: true, enumerable: false
    });
  }
  function defSpecies(ctor) {
    var get = function () { return this; };
    try {
      Object.defineProperty(get, "name",
        { value: "get [Symbol.species]", configurable: true });
    } catch (e) {}
    Object.defineProperty(ctor, Symbol.species,
      { get: get, configurable: true, enumerable: false });
  }
  function brand(map, obj, what) {
    var v = map.get(obj);
    if (v === undefined) throw new TypeError(what + ": illegal invocation");
    return v;
  }
  // Node ERR_INVALID_ARG_TYPE "Received ..." tail
  function nodeReceived(v) {
    if (v === undefined) return "undefined";
    if (v === null) return "null";
    var t = typeof v;
    if (t === "string") return "type string ('" + v + "')";
    if (t === "number" || t === "boolean")
      return "type " + t + " (" + String(v) + ")";
    if (t === "symbol") return "type symbol (" + String(v) + ")";
    if (t === "bigint") return "type bigint (" + String(v) + "n)";
    if (t === "function")
      return "type function (" +
        (v.name ? "[Function: " + v.name + "]"
                : "[Function (anonymous)]") + ")";
    var cn = v.constructor && v.constructor.name;
    return "an instance of " + (cn || "Object");
  }
  function checkOptionsObject(options) {
    if (options !== undefined && options !== null &&
        typeof options !== "object" &&
        typeof options !== "function")
      throw new TypeError(
        'The "options" argument must be of type object. ' +
        "Received " + nodeReceived(options));
  }
  function illegalCtor(name) {
    return function () { throw new TypeError(name + ": illegal constructor"); };
  }
  // Interface constructor shape: requires new, prototype chain,
  // Symbol.toStringTag on the prototype. WebIDL constructors
  // have a non-writable, non-enumerable, non-configurable
  // "prototype" and a spec length (optional args don't count);
  // MessagePort/MessageChannel keep the legacy writable one.
  var IFACE_LENGTH = {
    DOMException: 0, Event: 1, EventTarget: 0, TextEncoder: 0,
    TextDecoder: 0, ArrayBuffer: 1, DataView: 1,
    URLSearchParams: 0, URL: 1, URLPattern: 0, AbortSignal: 0,
    AbortController: 0, Headers: 0, Blob: 0, File: 2,
    FormData: 0, Request: 1, Response: 0, CryptoKey: 0,
    SubtleCrypto: 0, Crypto: 0, PerformanceEntry: 0,
    PerformanceMark: 1, PerformanceMeasure: 0, Performance: 0,
    PerformanceEntryList: 0, PerformanceObserver: 1,
    PerformanceResourceTiming: 0, Lock: 0, LockManager: 0,
    Scheduler: 0, Navigator: 0, MessagePort: 0,
    MessageChannel: 0, BroadcastChannel: 1,
    CountQueuingStrategy: 1, ByteLengthQueuingStrategy: 1,
    ReadableStreamBYOBReader: 1, ReadableStreamDefaultReader: 1,
    WritableStreamDefaultWriter: 1,
    ReadableStream: 0, WritableStream: 0, TransformStream: 0,
    TextEncoderStream: 0, TextDecoderStream: 0
  };
  function iface(name, ctor, proto) {
    Object.defineProperty(proto, Symbol.toStringTag,
      { value: name, configurable: true });
    Object.defineProperty(proto, "constructor",
      { value: ctor, writable: true, configurable: true });
    var writableProto = name === "MessagePort" ||
      name === "MessageChannel";
    Object.defineProperty(ctor, "prototype", {
      value: proto, writable: writableProto,
      enumerable: false, configurable: false
    });
    try {
      Object.defineProperty(ctor, "name", { value: name, configurable: true });
      if (name in IFACE_LENGTH)
        Object.defineProperty(ctor, "length",
          { value: IFACE_LENGTH[name], configurable: true });
    } catch (e) { /* engine may lock name; cosmetic only */ }
    return ctor;
  }
  function requireNew(self, ctor, name) {
    if (!(self instanceof ctor))
      throw new TypeError(name + " constructor requires new");
  }
  function toIntegerOrInfinity(x) {
    x = Number(x);
    if (Number.isNaN(x)) return 0;
    if (x === Infinity || x === -Infinity) return x;
    return Math.trunc(x);
  }
  function clampIndex(i, len) {
    if (i < 0) return Math.max(len + i, 0);
    return Math.min(i, len);
  }

  // ---- host helpers ----
  function nowUs() { return host(9000, 0); }
  function sleepMs(ms) { if (ms > 0) host(9001, Math.ceil(ms)); }
  function hostRandomB64(n) { return host(9002, n, "", "", true); }
  var hostInfo = { cpus: 1, platform: "linux", arch: "x86_64" };
  try {
    var infoJson = host(9008, 0, "", "", true);
    if (infoJson) hostInfo = JSON.parse(infoJson);
  } catch (e) { /* keep defaults */ }
  var startUs = nowUs();
  var timeOrigin = Date.now() - 0; // refined below with perf now

  // ---- base64 (atob/btoa + internal byte transport) ----
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var B64REV = {};
  for (var bi = 0; bi < 64; bi++) B64REV[B64[bi]] = bi;
  // RT6: byte transport must stay linear on React-sized
  // files (500KB+): chunked parts+join instead of per-char
  // rope concat (pool cap), charCodeAt instead of s[i].
  function bytesToB64(bytes) {
    var parts = [];
    var chunk = [];
    for (var i = 0; i < bytes.length; i += 3) {
      var rem = bytes.length - i;
      var v = bytes[i] << 16;
      if (rem > 1) v |= bytes[i + 1] << 8;
      if (rem > 2) v |= bytes[i + 2];
      chunk.push(B64[(v >> 18) & 63] + B64[(v >> 12) & 63] +
        (rem > 1 ? B64[(v >> 6) & 63] : "=") +
        (rem > 2 ? B64[v & 63] : "="));
      if (chunk.length >= 2048) {
        parts.push(chunk.join("")); chunk = [];
      }
    }
    parts.push(chunk.join(""));
    return parts.join("");
  }
  var B64REV_CODE = [];
  for (var bc = 0; bc < 128; bc++) B64REV_CODE[bc] = -1;
  for (var bd = 0; bd < 64; bd++)
    B64REV_CODE[B64.charCodeAt(bd)] = bd;
  function b64ToBytes(s) {
    var out = [];
    var acc = 0, accn = 0;
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code === 61) break; // "="
      var v = code < 128 ? B64REV_CODE[code] : -1;
      if (v < 0) continue;
      acc = (acc << 6) | v;
      accn += 6;
      if (accn >= 8) {
        accn -= 8;
        out.push((acc >> accn) & 255);
      }
    }
    return out;
  }
  function btoaFn(data) {
    data = String(data);
    var bytes = [];
    for (var i = 0; i < data.length; i++) {
      var c = data.charCodeAt(i);
      if (c > 255)
        throw new DOMException(
          "Invalid character",
          "InvalidCharacterError");
      bytes.push(c);
    }
    return bytesToB64(bytes);
  }
  function atobFn(data) {
    data = String(data).replace(/[\t\n\f\r ]/g, "");
    if (data.length % 4 === 1)
      throw new DOMException("Invalid character",
        "InvalidCharacterError");
    var pad = 0;
    if (data.endsWith("==")) pad = 2;
    else if (data.endsWith("=")) pad = 1;
    var body = pad ? data.slice(0, -pad) : data;
    for (var i = 0; i < body.length; i++) {
      if (B64REV[body[i]] === undefined)
        throw new DOMException("Invalid character",
          "InvalidCharacterError");
    }
    if (pad && data.length % 4 !== 0)
      throw new DOMException("Invalid character",
        "InvalidCharacterError");
    var bytes = b64ToBytes(body);
    var parts = [];
    for (var j = 0; j < bytes.length; j += 8192)
      parts.push(String.fromCharCode.apply(null,
        bytes.slice(j, j + 8192)));
    return parts.join("");
  }

  // ---- inspect (console formatting) ----
  // Node util.inspect defaults, mirroring the engine inspect
  // in js.tok: depth 2, <ref *N>/[Circular *N], constructor
  // prefixes, quote choice. inspect(v, maxDepth, showHidden);
  // strings are quoted (callers pass top-level strings raw).
  // breakLength wrapping + array column grouping included
  // (test 129); Promise state not shown.
  var inspectHook = null;
  function inspQuoteStr(v) {
    var hasS = v.indexOf("'") >= 0, hasD = v.indexOf('"') >= 0;
    var q = "'";
    if (hasS && !hasD) q = '"';
    else if (hasS && hasD && v.indexOf("`") < 0 &&
             v.indexOf("${") < 0) q = "`";
    var out = q;
    for (var i = 0; i < v.length; i++) {
      var c = v.charCodeAt(i), ch = v[i];
      if (ch === q || ch === "\\") out += "\\" + ch;
      else if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "\\r";
      else if (ch === "\t") out += "\\t";
      else if (c < 32 || c === 127)
        out += "\\x" + (c < 16 ? "0" : "") + c.toString(16).toUpperCase();
      else if (c >= 0xd800 && c <= 0xdfff &&
               !(c <= 0xdbff && i + 1 < v.length &&
                 v.charCodeAt(i + 1) >= 0xdc00 &&
                 v.charCodeAt(i + 1) <= 0xdfff) &&
               !(c >= 0xdc00 && i > 0 &&
                 v.charCodeAt(i - 1) >= 0xd800 &&
                 v.charCodeAt(i - 1) <= 0xdbff))
        out += "\\u" + c.toString(16);
      else out += ch;
    }
    return out + q;
  }
  function inspCtorName(v) {
    var cur = Object.getPrototypeOf(v), hops = 0;
    while (cur !== null && hops++ < 64) {
      var d = Object.getOwnPropertyDescriptor(cur, "constructor");
      if (d && typeof d.value === "function" &&
          d.value.prototype === cur) {
        var name = d.value.name;
        return name && name !== "Object" ? name : null;
      }
      cur = Object.getPrototypeOf(cur);
    }
    return null;
  }
  function inspKeys(v, showHidden) {
    var keys = showHidden ? Object.getOwnPropertyNames(v)
                          : Object.keys(v);
    Object.getOwnPropertySymbols(v).forEach(function (sym) {
      var d = Object.getOwnPropertyDescriptor(v, sym);
      if (d && (showHidden || d.enumerable)) keys.push(sym);
    });
    return keys;
  }
  function inspect(v, maxDepth, showHidden, opts) {
    if (maxDepth === undefined) maxDepth = 2;
    opts = opts || {};
    var maxArrayLength = opts.maxArrayLength === null
      ? Infinity
      : typeof opts.maxArrayLength === "number"
        ? Math.max(0, opts.maxArrayLength) : 100;
    var maxStringLength = opts.maxStringLength === null
      ? Infinity
      : typeof opts.maxStringLength === "number"
        ? opts.maxStringLength : 10000;
    var breakLength = typeof opts.breakLength === "number"
      ? opts.breakLength : 80;
    var compact = opts.compact === undefined ? 3 : opts.compact;
    var sortedOpt = opts.sorted || false;
    var colors = !!opts.colors;
    var getters = !!opts.getters;
    var numericSeparator = !!opts.numericSeparator;
    var customInspect = opts.customInspect !== false;
    var CUSTOM = Symbol.for("nodejs.util.inspect.custom");
    function colorize(text, code, close) {
      if (!colors) return text;
      return "\x1b[" + code + "m" + text +
        "\x1b[" + (close || 39) + "m";
    }
    function numericText(text) {
      if (!numericSeparator) return text;
      var m = /^(-?)(\d+)(\.\d+)?([eE][+-]?\d+)?$/.exec(text);
      if (!m) return text;
      var intPart = m[2].replace(/\B(?=(\d{3})+(?!\d))/g, "_");
      var frac = m[3]
        ? "." + m[3].slice(1).replace(/(\d{3})(?=\d)/g, "$1_")
        : "";
      return m[1] + intPart + frac + (m[4] || "");
    }
    function stringText(val) {
      if (val.length > maxStringLength && maxStringLength >= 0)
        return colorize(inspQuoteStr(
          val.slice(0, maxStringLength)), 32) +
          "... " + (val.length - maxStringLength) +
          " more characters";
      return colorize(inspQuoteStr(val), 32);
    }
    var refs = new Map();
    // pre-scan for circular ancestors within the depth limit
    (function scan(val, depth, anc) {
      if (val === null || typeof val !== "object") return;
      if (inspectHook && typeof inspectHook(val, depth) === "string")
        return;
      if (customInspect && typeof val[CUSTOM] === "function")
        return;
      if (isTypedArray(val) || isArrayBuffer(val) ||
          val instanceof Date || val instanceof RegExp ||
          val instanceof WeakMap || val instanceof WeakSet)
        return;
      if (anc.indexOf(val) >= 0) {
        if (!refs.has(val)) refs.set(val, refs.size + 1);
        return;
      }
      if (depth > maxDepth) return;
      anc.push(val);
      if (val instanceof Map)
        val.forEach(function (mv, mk) {
          scan(mk, depth + 1, anc); scan(mv, depth + 1, anc);
        });
      else if (val instanceof Set)
        val.forEach(function (sv) { scan(sv, depth + 1, anc); });
      else {
        var scanKeys = inspKeys(val, showHidden);
        if (val instanceof Error && !showHidden)
          ["cause", "errors"].forEach(function (k) {
            var d = Object.getOwnPropertyDescriptor(val, k);
            if (d && !d.enumerable) scanKeys.push(k);
          });
        scanKeys.forEach(function (k) {
          var d = Object.getOwnPropertyDescriptor(val, k);
          if (d && "value" in d) scan(d.value, depth + 1, anc);
        });
      }
      anc.pop();
    })(v, 0, []);
    function indentLines(str, pad) {
      return str.split("\n").map(function (l, i) {
        return i === 0 ? l : pad + l;
      }).join("\n");
    }
    function visibleLen(s) {
      return s.replace(/\x1b\[[0-9;]*m/g, "").length;
    }
    // Join child parts: single-line "{ a, b }" when it fits
    // breakLength (counting the prefix already on the line),
    // otherwise Node's multiline form; arrays with >6 entries
    // group into padded columns under compact=3 (column count
    // approximated from entry count/lengths). A multiline
    // part (Error stack) forces multiline parents.
    // nesting height of a value, capped at cap+1; compact=N
    // keeps subtrees of height <= N on one line (Node)
    function heightOf(val, anc, cap, depth) {
      if (val === null || typeof val !== "object") return 0;
      if (anc.indexOf(val) >= 0) return 0;
      if (depth > maxDepth) return 0;
      if (cap <= 0) return 1;
      anc.push(val);
      var max = 0;
      function see(child) {
        var h = heightOf(child, anc, cap - 1, depth + 1);
        if (h > max) max = h;
      }
      if (val instanceof Map)
        val.forEach(function (mv, mk) { see(mk); see(mv); });
      else if (val instanceof Set)
        val.forEach(function (sv) { see(sv); });
      else if (!isTypedArray(val) && !isArrayBuffer(val) &&
               !(val instanceof Date) && !(val instanceof RegExp) &&
               !(val instanceof WeakMap) && !(val instanceof WeakSet)) {
        inspKeys(val, showHidden).forEach(function (k) {
          var d = Object.getOwnPropertyDescriptor(val, k);
          if (d && "value" in d) see(d.value);
        });
      }
      anc.pop();
      return max + 1;
    }
    function joinParts(parts, open, close, indent, prefixLen,
                       group, alignRight, height) {
      if (!parts.length) return open + close;
      var single = open + " " + parts.join(", ") + " " + close;
      var multi = parts.some(function (x) {
        return x.indexOf("\n") >= 0;
      });
      if (compact === true && !multi) return single;
      var grouping = group && compact !== false && !multi &&
        parts.length > 6;
      if (compact !== false && !multi && !grouping &&
          !(typeof compact === "number" && height !== undefined &&
            height > compact) &&
          prefixLen + visibleLen(single) <= breakLength - 9)
        return single;
      if (grouping) {
        var entries = parts.slice();
        var tail = null;
        if (entries[entries.length - 1].startsWith("... ")) {
          tail = entries.pop();
        }
        var minLen = Infinity, maxLen = 0;
        entries.forEach(function (e) {
          var l = visibleLen(e);
          if (l < minLen) minLen = l;
          if (l > maxLen) maxLen = l;
        });
        var columns = Math.min(12,
          Math.round(Math.sqrt(2.5 * entries.length)));
        if (minLen >= 3)
          columns = Math.min(columns,
            Math.max(2, Math.floor(16 / maxLen)));
        columns = Math.max(1, Math.min(columns, entries.length));
        var widths = [];
        entries.forEach(function (e, i) {
          var col = i % columns;
          widths[col] = Math.max(widths[col] || 0, visibleLen(e));
        });
        var rows = [];
        for (var r = 0; r < entries.length; r += columns) {
          var cells = [];
          for (var c = 0; c < columns &&
               r + c < entries.length; c++) {
            var idx = r + c;
            var cell = entries[idx];
            var padLen = widths[c] - visibleLen(cell);
            var lastOverall = idx === entries.length - 1 && !tail;
            if (alignRight && alignRight[idx])
              cell = " ".repeat(padLen) + cell;
            if (!lastOverall) cell += ",";
            if (!(alignRight && alignRight[idx]) &&
                c < columns - 1 && idx + 1 < entries.length)
              cell += " ".repeat(padLen);
            cells.push(cell);
          }
          rows.push("  " + cells.join(" "));
        }
        if (tail) rows.push("  " + tail);
        return open + "\n" + rows.join("\n") + "\n" + close;
      }
      return open + "\n" + parts.map(function (x) {
        return "  " + indentLines(x, "  ");
      }).join(",\n") + "\n" + close;
    }
    function sortedKeys(keys) {
      if (!sortedOpt) return keys;
      var strs = keys.filter(function (k) {
        return typeof k === "string";
      });
      var syms = keys.filter(function (k) {
        return typeof k !== "string";
      });
      if (typeof sortedOpt === "function") strs.sort(sortedOpt);
      else strs.sort();
      return strs.concat(syms);
    }
    function recError(val, depth, anc, indent, prefixLen) {
      if (anc.indexOf(val) >= 0) {
        if (!refs.has(val)) refs.set(val, refs.size + 1);
        return "[Circular *" + refs.get(val) + "]";
      }
      var ctorName = inspCtorName(val);
      var name = val.name;
      var message = val.message === undefined || val.message === null
        ? "" : String(val.message);
      var header;
      if (typeof name === "string") {
        var disp = name === "Error" && ctorName ? ctorName : name;
        header = disp && message ? disp + ": " + message
                 : disp || message;
      } else {
        header = String(name) + " [Error]" +
                 (message ? ": " + message : "");
      }
      var stack = val.stack;
      var keys = inspKeys(val, showHidden).filter(function (k) {
        if (showHidden) return true;
        if (k === "message") return false;
        if (k === "name") {
          return typeof name === "string" && name !== "" &&
            typeof stack === "string" &&
            stack.indexOf("\n") >= 0 &&
            !stack.startsWith(name + ":") &&
            !stack.startsWith(name + "\n");
        }
        return true;
      });
      if (!showHidden)
        ["cause", "errors"].forEach(function (k) {
          var d = Object.getOwnPropertyDescriptor(val, k);
          if (d && !d.enumerable) keys.push(k);
        });
      if (depth > maxDepth && keys.length) return "[Error]";
      var base;
      if (typeof stack === "string" && stack.indexOf("\n") >= 0 &&
          stack.split("\n").slice(1).join("").trim() !== "") {
        base = stack;
        if (name === "Error" && ctorName && ctorName !== "Error" &&
            (base.startsWith("Error:") || base.startsWith("Error\n")))
          base = ctorName + base.slice(5);
        else if (typeof name !== "string" &&
                 base.startsWith(String(name) + ":"))
          base = String(name) + " [Error]" +
                 base.slice(String(name).length);
      } else if (typeof stack === "string" && stack !== "") {
        base = "[" + stack + "]";
      } else if (stack) {
        base = "[" + header + "\n    " +
               rec(stack, depth + 1, anc, indent + 4,
                   indent + 4) + "]";
      } else {
        base = "[" + header + "]";
      }
      var prefix = refs.has(val)
        ? "<ref *" + refs.get(val) + "> " : "";
      if (!keys.length) return prefix + base;
      anc.push(val);
      var parts = keys.map(function (k) {
        if (showHidden && k === "stack") {
          var d = Object.getOwnPropertyDescriptor(val, k);
          if (d && "value" in d)
            return "[stack]: [Getter/Setter]";
        }
        return inspProp(val, k, depth, anc, showHidden, indent);
      });
      anc.pop();
      var multi = base.indexOf("\n") >= 0 || parts.some(function (x) {
        return x.indexOf("\n") >= 0;
      });
      if (!multi && compact !== false &&
          indent + visibleLen(base) + 4 +
            parts.join(", ").length <= breakLength - 9)
        return prefix + base + " { " + parts.join(", ") + " }";
      return prefix + base + " {\n" + parts.map(function (x) {
        return "  " + indentLines(x, "  ");
      }).join(",\n") + "\n}";
    }
    function arrayBufferText(val) {
      var bytes = new Uint8ArrayCtor(val);
      var lim = Math.min(bytes.length, 50);
      var hex = [];
      for (var i = 0; i < lim; i++)
        hex.push(bytes[i].toString(16).padStart(2, "0"));
      var contents = "<" + hex.join(" ") +
        (bytes.length > lim
          ? (hex.length ? " " : "") + "... " +
            (bytes.length - lim) + " more bytes" : "") + ">";
      return "ArrayBuffer { [Uint8Contents]: " + contents +
        ", [byteLength]: " + val.byteLength + " }";
    }
    function rec(val, depth, anc, indent, prefixLen) {
      if (inspectHook && val !== null && typeof val === "object") {
        var hooked = inspectHook(val, depth);
        if (typeof hooked === "string") return hooked;
      }
      if (val === null) return colorize("null", 1, 22);
      if (val === undefined) return colorize("undefined", 90);
      var t = typeof val;
      if (t === "string") return stringText(val);
      if (t === "number")
        return colorize(numericText(
          sameValue(val, -0) ? "-0" : String(val)), 33);
      if (t === "boolean" || t === "bigint")
        return colorize(
          (t === "bigint" ? numericText(String(val)) : String(val)) +
          (t === "bigint" ? "n" : ""), 33);
      if (t === "symbol") return colorize(String(val), 32);
      if (customInspect &&
          (t === "object" || t === "function") &&
          typeof val[CUSTOM] === "function") {
        var customOpts = {};
        Object.keys(opts).forEach(function (k) {
          customOpts[k] = opts[k];
        });
        customOpts.depth = maxDepth - depth;
        var customResult = val[CUSTOM].call(
          val, maxDepth - depth, customOpts,
          function (inner, innerOpts) {
            var merged = {};
            Object.keys(opts).forEach(function (k) {
              merged[k] = opts[k];
            });
            if (innerOpts)
              Object.keys(innerOpts).forEach(function (k) {
                merged[k] = innerOpts[k];
              });
            return inspect(inner,
              merged.depth === null ? Infinity
                : typeof merged.depth === "number"
                  ? merged.depth : maxDepth,
              !!merged.showHidden, merged);
          });
        return typeof customResult === "string" ? customResult
          : rec(customResult, depth, anc, indent, prefixLen);
      }
      if (t === "function") {
        var pd = Object.getOwnPropertyDescriptor(val, "prototype");
        if (pd && pd.writable === false)
          return colorize("[class" + (val.name ? " " + val.name
                                      : " (anonymous)") + "]", 36);
        var cn = val.constructor && val.constructor.name;
        var kind = cn === "AsyncFunction" ? "AsyncFunction"
          : cn === "GeneratorFunction" ? "GeneratorFunction"
          : cn === "AsyncGeneratorFunction" ? "AsyncGeneratorFunction"
          : "Function";
        return colorize("[" + kind + (val.name ? ": " + val.name
                                      : " (anonymous)") + "]", 36);
      }
      if (isTypedArray(val)) {
        var name = val[Symbol.toStringTag] || "TypedArray";
        var items = [], align = [];
        var lim = Math.min(val.length, maxArrayLength);
        for (var i = 0; i < lim; i++) {
          items.push(rec(val[i], depth + 1, anc, indent + 2,
                         indent + 2));
          align.push(typeof val[i] === "number" ||
                     typeof val[i] === "bigint");
        }
        if (val.length > lim) {
          items.push("... " + (val.length - lim) + " more items");
          align.push(false);
        }
        var header = name + "(" + val.length + ") ";
        return header + joinParts(items, "[", "]", indent,
          indent, true, align, 1);
      }
      if (isArrayBuffer(val)) return arrayBufferText(val);
      if (dataViewBrand.has(val))
        return "DataView {\n" +
          "  [byteLength]: " + val.byteLength + ",\n" +
          "  [byteOffset]: " + val.byteOffset + ",\n" +
          "  [buffer]: " + arrayBufferText(val.buffer) + "\n}";
      if (val instanceof WeakMap)
        return "WeakMap { <items unknown> }";
      if (val instanceof WeakSet)
        return "WeakSet { <items unknown> }";
      if (val instanceof Date)
        return colorize(isNaN(val.getTime()) ? "Invalid Date"
                                             : val.toISOString(),
                        35);
      if (val instanceof RegExp) return colorize(String(val), 31);
      if (val instanceof Error)
        return recError(val, depth, anc, indent, prefixLen);
      if (typeof promiseStateFn === "function") {
        var pstate = promiseStateFn(val);
        if (pstate && pstate[0] >= 0) {
          if (depth > maxDepth) return "[Promise]";
          var pcn = inspCtorName(val);
          var plabel = pcn && pcn !== "Promise"
            ? pcn + " [Promise]" : "Promise";
          var pparts = [];
          if (pstate[0] === 0) pparts.push("<pending>");
          else if (pstate[0] === 2)
            pparts.push("<rejected> " +
              rec(pstate[1], depth + 1, anc, indent + 2,
                  indent + 13));
          else
            pparts.push(rec(pstate[1], depth + 1, anc,
                            indent + 2, indent + 2));
          inspKeys(val, showHidden).forEach(function (k) {
            pparts.push(inspProp(val, k, depth, anc,
                                 showHidden, indent));
          });
          var pbody = joinParts(pparts, "{", "}", indent,
                                indent, false, null, 1);
          return plabel + " " + pbody;
        }
      }
      if (anc.indexOf(val) >= 0) {
        if (!refs.has(val)) refs.set(val, refs.size + 1);
        return "[Circular *" + refs.get(val) + "]";
      }
      var isArr = Array.isArray(val);
      if (depth > maxDepth)
        return isArr ? "[Array]"
          : val instanceof Map ? "[Map]"
          : val instanceof Set ? "[Set]" : "[Object]";
      var prefix = refs.has(val) ? "<ref *" + refs.get(val) + "> " : "";
      anc.push(val);
      var out;
      if (isArr) {
        var parts = [], alignR = [], ai = 0;
        var elemLim = Math.min(val.length, maxArrayLength);
        while (ai < elemLim) {
          if (!(ai in val)) {
            var run = 0;
            while (ai < elemLim && !(ai in val)) { run++; ai++; }
            parts.push("<" + run + (run === 1 ? " empty item>"
                                              : " empty items>"));
            alignR.push(false);
            continue;
          }
          var ed = Object.getOwnPropertyDescriptor(val, ai);
          if (ed && !("value" in ed)) {
            parts.push(ed.get && ed.set ? "[Getter/Setter]"
              : ed.get ? "[Getter]" : "[Setter]");
            alignR.push(false);
          } else {
            parts.push(rec(val[ai], depth + 1, anc, indent + 2,
                           indent + 2));
            alignR.push(typeof val[ai] === "number" ||
                        typeof val[ai] === "bigint");
          }
          ai++;
        }
        if (val.length > elemLim) {
          var remaining = val.length - elemLim;
          parts.push("... " + remaining +
            (remaining === 1 ? " more item" : " more items"));
          alignR.push(false);
        }
        sortedKeys(inspKeys(val, showHidden)).forEach(function (k) {
          if (typeof k === "string" && /^(0|[1-9][0-9]*)$/.test(k) &&
              Number(k) < val.length) return;
          parts.push(inspProp(val, k, depth, anc, showHidden,
                              indent));
          alignR.push(false);
        });
        var acn = inspCtorName(val);
        var aHeader = acn && acn !== "Array"
          ? acn + "(" + val.length + ") " : "";
        out = prefix + aHeader +
          joinParts(parts, "[", "]", indent, indent,
            true, alignR,
            typeof compact === "number"
              ? heightOf(val, anc.slice(0, -1), compact, depth) : 1);
      } else if (val instanceof Map || val instanceof Set) {
        var isMap = val instanceof Map, mp = [], count = 0;
        val.forEach(function (mv, mk) {
          if (count >= maxArrayLength) return;
          count++;
          if (isMap) {
            var keyText = rec(mk, depth + 1, anc, indent + 2,
                              indent + 2);
            mp.push(keyText + " => " +
              rec(mv, depth + 1, anc, indent + 2,
                  indent + 2 + visibleLen(keyText) + 4));
          } else {
            mp.push(rec(mv, depth + 1, anc, indent + 2,
                        indent + 2));
          }
        });
        if (val.size > count) {
          var rem = val.size - count;
          mp.push("... " + rem +
            (rem === 1 ? " more item" : " more items"));
        }
        var mcn = inspCtorName(val);
        var label = isMap ? "Map" : "Set";
        var mHeader = (mcn && mcn !== label
          ? mcn + "(" + val.size + ") [" + label + "]"
          : label + "(" + val.size + ")");
        out = prefix + mHeader +
          (mp.length
            ? " " + joinParts(mp, "{", "}", indent, indent,
                false, null,
                typeof compact === "number"
                  ? heightOf(val, anc.slice(0, -1), compact, depth) : 1)
            : " {}");
      } else {
        var keys = sortedKeys(inspKeys(val, showHidden));
        var kp = keys.map(function (k) {
          return inspProp(val, k, depth, anc, showHidden, indent);
        });
        var ocn = null;
        if (Object.getPrototypeOf(val) !== null) {
          ocn = inspCtorName(val);
          if (!ocn && !kp.length) {
            var tag = val[Symbol.toStringTag];
            if (typeof tag === "string") ocn = tag;
          }
        }
        var oHeader = Object.getPrototypeOf(val) === null
          ? "[Object: null prototype] "
          : ocn ? ocn + " " : "";
        var body = joinParts(kp, "{", "}", indent, indent,
          false, null,
          typeof compact === "number"
            ? heightOf(val, anc.slice(0, -1), compact, depth) : 1);
        out = prefix + oHeader + body;
      }
      anc.pop();
      return out;
    }
    function inspProp(val, k, depth, anc, hidden, indent) {
      var d = Object.getOwnPropertyDescriptor(val, k);
      var key;
      if (typeof k === "symbol") key = String(k);
      else if (d && !d.enumerable &&
               (hidden || k === "cause" || k === "errors"))
        key = "[" + k + "]";
      else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) key = k;
      else key = inspQuoteStr(k);
      var childPrefix = indent + 2 + key.length + 2;
      if (!d)
        return key + ": " + rec(val[k], depth + 1, anc,
                                indent + 2, childPrefix);
      if (!("value" in d)) {
        var label = d.get && d.set ? "[Getter/Setter]"
          : d.get ? "[Getter]" : "[Setter]";
        if (getters && d.get) {
          var got;
          try { got = val[k]; }
          catch (e) {
            return key + ": " + label.slice(0, -1) +
              ": <Inspection threw (" + String(e) + ")>]";
          }
          return key + ": " + label.slice(0, -1) + ": " +
            rec(got, depth + 1, anc, indent + 2,
                childPrefix + label.length + 2) + "]";
        }
        return key + ": " + label;
      }
      return key + ": " + rec(d.value, depth + 1, anc,
                              indent + 2, childPrefix);
    }
    return rec(v, 0, [], 0, 0);
  }
  // util.format-shaped: %s %d %i %f %j %o %O %c %%
  function formatArgs(args, fmtOpts) {
    function fmtDepth(dflt) {
      if (fmtOpts && fmtOpts.depth === null) return Infinity;
      if (fmtOpts && typeof fmtOpts.depth === "number")
        return fmtOpts.depth;
      return dflt;
    }
    if (!args.length) return "";
    var first = args[0];
    if (typeof first !== "string" || args.length === 1 ||
        first.indexOf("%") < 0) {
      return args.map(function (a) {
        return typeof a === "string" ? a
          : inspect(a, fmtDepth(2), false, fmtOpts);
      }).join(" ");
    }
    var out = "", ai = 1;
    for (var i = 0; i < first.length; i++) {
      var ch = first[i];
      if (ch !== "%" || i + 1 >= first.length) { out += ch; continue; }
      var spec = first[i + 1];
      if (spec === "%") { out += "%"; i++; continue; }
      if ("sdifjoOc".indexOf(spec) < 0) { out += ch; continue; }
      i++;
      if (ai >= args.length) { out += "%" + spec; continue; }
      var arg = args[ai++];
      if (spec === "s") {
        if (typeof arg === "bigint") out += String(arg) + "n";
        else if (typeof arg === "number" && sameValue(arg, -0))
          out += "-0";
        else if (arg !== null && typeof arg === "object" &&
                 !isTypedArray(arg) &&
                 (typeof arg.toString !== "function" ||
                  arg.toString === Object.prototype.toString ||
                  arg.toString === Array.prototype.toString ||
                  arg instanceof Date || arg instanceof RegExp ||
                  arg instanceof Error))
          out += inspect(arg, 0, false, fmtOpts);
        else out += String(arg);
      }
      else if (spec === "d") out += typeof arg === "bigint"
        ? String(arg) + "n" : String(Number(arg));
      else if (spec === "i") out += typeof arg === "bigint"
        ? String(arg) + "n" : String(parseInt(arg, 10));
      else if (spec === "f") out += String(parseFloat(arg));
      else if (spec === "j") {
        try { out += JSON.stringify(arg); }
        catch (e) { out += "[Circular]"; }
      }
      else if (spec === "c") { /* CSS: consumed, not rendered */ }
      else if (spec === "o") out += inspect(arg,
        fmtOpts && typeof fmtOpts.depth === "number"
          ? fmtOpts.depth : Infinity, true, fmtOpts);
      else out += inspect(arg, fmtDepth(2), false, fmtOpts);
    }
    while (ai < args.length) {
      var rest = args[ai++];
      out += " " + (typeof rest === "string" ? rest
        : inspect(rest, fmtDepth(2), false, fmtOpts));
    }
    return out;
  }

  var PRELUDE_TAGS = ["URL", "Headers", "Request", "Response",
    "Blob", "File", "FormData", "URLSearchParams", "URLPattern",
    "Event", "CustomEvent", "MessageEvent", "ErrorEvent",
    "PromiseRejectionEvent", "EventTarget", "AbortSignal",
    "AbortController", "DOMException", "MessageChannel",
    "MessagePort", "BroadcastChannel", "ReadableStream",
    "WritableStream", "TransformStream", "TextEncoder",
    "TextDecoder", "Crypto", "SubtleCrypto", "Performance",
    "Navigator", "console", "DataView"];
  function isPreludeObject(v) {
    if (v === null || typeof v !== "object") return false;
    if (isTypedArray(v) || isArrayBuffer(v)) return true;
    var tag = v[Symbol.toStringTag];
    return typeof tag === "string" && PRELUDE_TAGS.indexOf(tag) >= 0;
  }
  // ---- console (full-ish; plain log delegates to the engine
  // formatter so existing output shapes do not change) ----
  function makeConsole(writeOut, writeErr) {
    var counts = new Map();
    var timers = new Map();
    var indent = 0;
    function emit(write, args, delegate) {
      var needsFormat = indent > 0 ||
        (args.length > 1 && typeof args[0] === "string" && args[0].indexOf("%") >= 0) ||
        args.some(function (a) { return isPreludeObject(a); });
      if (delegate && !needsFormat) {
        delegate.apply(engineConsole, args);
        return;
      }
      var text = formatArgs(args);
      if (indent > 0) {
        var pad = "";
        for (var i = 0; i < indent; i++) pad += "  ";
        text = text.split("\n").map(function (l) { return pad + l; }).join("\n");
      }
      write(text);
    }
    var c = {};
    c.log = function () { emit(writeOut, [].slice.call(arguments), engineConsole.log); };
    c.info = function () { emit(writeOut, [].slice.call(arguments), engineConsole.info); };
    c.debug = function () { emit(writeOut, [].slice.call(arguments), engineConsole.debug); };
    c.warn = function () { emit(writeErr, [].slice.call(arguments), engineConsole.warn); };
    c.error = function () { emit(writeErr, [].slice.call(arguments), engineConsole.error); };
    c.dir = function (obj, options) {
      var depth = !options || options.depth === undefined ? 2
        : options.depth === null ? Infinity : options.depth;
      writeOut(inspect(obj, depth,
        !!(options && options.showHidden), options));
    };
    c.dirxml = function () { c.log.apply(null, arguments); };
    c.assert = function (cond) {
      if (cond) return;
      var args = [].slice.call(arguments, 1);
      var msg = args.length ? formatArgs(args) : "";
      writeErr("Assertion failed" + (msg ? ": " + msg : ""));
    };
    c.count = function (label) {
      label = label === undefined ? "default" : String(label);
      var n = (counts.get(label) || 0) + 1;
      counts.set(label, n);
      writeOut(label + ": " + n);
    };
    c.countReset = function (label) {
      label = label === undefined ? "default" : String(label);
      if (!counts.has(label)) {
        writeErr("Warning: Count for '" + label + "' does not exist");
        return;
      }
      counts.delete(label);
    };
    c.time = function (label) {
      label = label === undefined ? "default" : String(label);
      if (timers.has(label)) {
        writeErr("Warning: Label '" + label + "' already exists for console.time()");
        return;
      }
      timers.set(label, nowUs());
    };
    function timeText(label) {
      var t0 = timers.get(label);
      if (t0 === undefined) return null;
      var ms = (nowUs() - t0) / 1000;
      return label + ": " + ms.toFixed(3) + "ms";
    }
    c.timeLog = function (label) {
      label = label === undefined ? "default" : String(label);
      var text = timeText(label);
      if (text === null) {
        writeErr("Warning: No such label '" + label + "' for console.timeLog()");
        return;
      }
      var args = [].slice.call(arguments, 1);
      writeOut(args.length ? text + " " + formatArgs(args) : text);
    };
    c.timeEnd = function (label) {
      label = label === undefined ? "default" : String(label);
      var text = timeText(label);
      if (text === null) {
        writeErr("Warning: No such label '" + label + "' for console.timeEnd()");
        return;
      }
      timers.delete(label);
      writeOut(text);
    };
    c.group = function () {
      if (arguments.length) c.log.apply(null, arguments);
      indent++;
    };
    c.groupCollapsed = c.group;
    c.groupEnd = function () { if (indent > 0) indent--; };
    c.clear = function () { /* non-TTY: Node no-ops too */ };
    c.trace = function () {
      var msg = arguments.length ? formatArgs([].slice.call(arguments)) : "";
      // The engine keeps no JS stack strings; honest partial.
      writeErr("Trace" + (msg ? ": " + msg : ""));
    };
    c.table = function (data, columns) {
      if (data === null || typeof data !== "object") {
        c.log(data);
        return;
      }
      // Normalise to [indexLabel, value] rows. Map/Set get
      // (iteration index) (+ Key for Map) and a Values column;
      // arrays/plain objects get (index), one column per key
      // of object rows, plus Values for primitive rows.
      var indexHeader = "(index)";
      var rows = [];
      var isMap = data instanceof Map;
      var isSet = data instanceof Set;
      if (isMap || isSet) {
        indexHeader = "(iteration index)";
        var iter = 0;
        data.forEach(function (value, key) {
          rows.push(isMap ? [String(iter++), key, value]
                          : [String(iter++), value]);
        });
      } else if (Array.isArray(data)) {
        data.forEach(function (value, i) {
          rows.push([String(i), value]);
        });
      } else {
        Object.keys(data).forEach(function (key) {
          rows.push([key, data[key]]);
        });
      }
      function cellText(value) {
        return inspect(value, 1, false,
                       { breakLength: Infinity });
      }
      var header, body;
      if (isMap || isSet) {
        header = isMap ? [indexHeader, "Key", "Values"]
                       : [indexHeader, "Values"];
        body = rows.map(function (row) {
          return isMap
            ? [row[0], cellText(row[1]), cellText(row[2])]
            : [row[0], cellText(row[1])];
        });
      } else {
        var cols = [];
        var hasPrimitive = false;
        rows.forEach(function (row) {
          var value = row[1];
          if (value !== null && typeof value === "object") {
            Object.keys(value).forEach(function (k) {
              if (cols.indexOf(k) < 0) cols.push(k);
            });
          } else hasPrimitive = true;
        });
        if (columns && columns.length) {
          cols = columns.map(String);
          hasPrimitive = false;
          // Node still shows Values (blank) for primitive
          // data when columns are given.
          if (!rows.some(function (row) {
                return row[1] !== null &&
                  typeof row[1] === "object";
              }) && rows.length)
            cols = ["Values"];
        }
        var showValues = hasPrimitive || !cols.length && rows.length;
        header = [indexHeader].concat(cols);
        if (showValues) header.push("Values");
        body = rows.map(function (row) {
          var value = row[1];
          var isObj = value !== null && typeof value === "object";
          var cells = [row[0]].concat(cols.map(function (k) {
            if (!isObj || !(k in value)) return "";
            return cellText(value[k]);
          }));
          if (showValues)
            cells.push(isObj || (columns && columns.length)
              ? "" : cellText(value));
          return cells;
        });
      }
      var widths = header.map(function (h, ci) {
        var w = h.length;
        body.forEach(function (r) {
          w = Math.max(w, r[ci].length);
        });
        return w;
      });
      function border(left, mid, right) {
        return left + widths.map(function (w) {
          return "─".repeat(w + 2);
        }).join(mid) + right;
      }
      function line(cells) {
        return "│ " + cells.map(function (cell, ci) {
          return cell + " ".repeat(widths[ci] - cell.length);
        }).join(" │ ") + " │";
      }
      var out = [border("┌", "┬", "┐"), line(header),
                 border("├", "┼", "┤")];
      body.forEach(function (r) { out.push(line(r)); });
      out.push(border("└", "┴", "┘"));
      var text = out.join("\n");
      if (indent > 0) {
        var pad = "";
        for (var i = 0; i < indent; i++) pad += "  ";
        text = text.split("\n").map(function (l) {
          return pad + l;
        }).join("\n");
      }
      writeOut(text);
    };
    c.profile = function () {};
    c.profileEnd = function () {};
    c.timeStamp = function () {};
    c.context = function () { return c; };
    Object.keys(c).forEach(function (k) {
      if (typeof c[k] === "function" && c[k].name === "") {
        try {
          Object.defineProperty(c[k], "name",
            { value: k, configurable: true });
        } catch (e) {}
      }
    });
    return c;
  }
  function ConsoleCtor(options) {
    requireNew(this, ConsoleCtor, "Console");
    var out = options && options.stdout;
    var err = (options && options.stderr) || out;
    function writer(stream, fallback) {
      if (stream && typeof stream.write === "function")
        return function (text) { stream.write(text + "\n"); };
      if (typeof stream === "function")
        return function (text) { stream(text + "\n"); };
      return fallback;
    }
    var inner = makeConsole(
      writer(out, function (t) { engineConsole.log(t); }),
      writer(err, function (t) { engineConsole.error(t); }));
    Object.assign(this, inner);
  }
  Object.defineProperty(ConsoleCtor.prototype, Symbol.toStringTag,
    { value: "Console", configurable: true });
  var consoleObj = makeConsole(
    function (t) { engineConsole.log(t); },
    function (t) { engineConsole.error(t); });
  consoleObj.Console = ConsoleCtor;
  Object.defineProperty(consoleObj, Symbol.toStringTag,
    { value: "console", configurable: true });

  // ---- DOMException (instanceof Error, unlike Pluto's) ----
  var DOM_EXC_CODES = {
    IndexSizeError: 1, HierarchyRequestError: 3, WrongDocumentError: 4,
    InvalidCharacterError: 5, NoModificationAllowedError: 7,
    NotFoundError: 8, NotSupportedError: 9, InUseAttributeError: 10,
    InvalidStateError: 11, SyntaxError: 12, InvalidModificationError: 13,
    NamespaceError: 14, InvalidAccessError: 15, TypeMismatchError: 17,
    SecurityError: 18, NetworkError: 19, AbortError: 20,
    URLMismatchError: 21, QuotaExceededError: 22, TimeoutError: 23,
    InvalidNodeTypeError: 24, DataCloneError: 25
  };
  var domExcBrand = new WeakMap();
  function DOMException(message, name) {
    requireNew(this, DOMException, "DOMException");
    message = message === undefined ? "" : String(message);
    name = name === undefined ? "Error" : String(name);
    domExcBrand.set(this, { message: message, name: name });
    if (Error.captureStackTrace)
      Error.captureStackTrace(this, DOMException);
  }
  var domExcProto = Object.create(Error.prototype);
  defGetter(domExcProto, "code", function () {
    var b = brand(domExcBrand, this, "DOMException.prototype.code");
    return DOM_EXC_CODES[b.name] || 0;
  });
  defGetter(domExcProto, "message", function () {
    return brand(domExcBrand, this,
      "DOMException.prototype.message").message;
  });
  defGetter(domExcProto, "name", function () {
    return brand(domExcBrand, this,
      "DOMException.prototype.name").name;
  });
  iface("DOMException", DOMException, domExcProto);
  // Error.isError brand: DOMException is an Error subclass in
  // Node/browsers, but the engine brand only marks engine
  // errors; wrap once so branded DOMExceptions count too.
  if (typeof Error.isError === "function" &&
      !Error.isError(new DOMException(""))) {
    var engineIsError = Error.isError;
    Object.defineProperty(Error, "isError", {
      value: function isError(value) {
        return engineIsError(value) || domExcBrand.has(value);
      }, writable: true, configurable: true, enumerable: false
    });
  }
  // Legacy constant names are irregular (INUSE, URL_MISMATCH)
  // and three codes have no modern name; table is exact.
  [["INDEX_SIZE_ERR", 1], ["DOMSTRING_SIZE_ERR", 2],
   ["HIERARCHY_REQUEST_ERR", 3], ["WRONG_DOCUMENT_ERR", 4],
   ["INVALID_CHARACTER_ERR", 5], ["NO_DATA_ALLOWED_ERR", 6],
   ["NO_MODIFICATION_ALLOWED_ERR", 7], ["NOT_FOUND_ERR", 8],
   ["NOT_SUPPORTED_ERR", 9], ["INUSE_ATTRIBUTE_ERR", 10],
   ["INVALID_STATE_ERR", 11], ["SYNTAX_ERR", 12],
   ["INVALID_MODIFICATION_ERR", 13], ["NAMESPACE_ERR", 14],
   ["INVALID_ACCESS_ERR", 15], ["VALIDATION_ERR", 16],
   ["TYPE_MISMATCH_ERR", 17], ["SECURITY_ERR", 18],
   ["NETWORK_ERR", 19], ["ABORT_ERR", 20],
   ["URL_MISMATCH_ERR", 21], ["QUOTA_EXCEEDED_ERR", 22],
   ["TIMEOUT_ERR", 23], ["INVALID_NODE_TYPE_ERR", 24],
   ["DATA_CLONE_ERR", 25]].forEach(function (pair) {
    var desc = { value: pair[1], writable: false,
                 enumerable: true, configurable: false };
    Object.defineProperty(DOMException, pair[0], desc);
    Object.defineProperty(domExcProto, pair[0], desc);
  });

  // ---- Event / EventTarget ----
  var eventBrand = new WeakMap();
  function Event(type, options) {
    requireNew(this, Event, "Event");
    if (arguments.length < 1)
      throw new TypeError("Event constructor: type is required");
    options = options || {};
    eventBrand.set(this, {
      type: String(type),
      bubbles: !!options.bubbles,
      cancelable: !!options.cancelable,
      composed: !!options.composed,
      target: null, currentTarget: null, phase: 0,
      defaultPrevented: false, stopProp: false, stopImm: false,
      timeStamp: perfNow(), isTrusted: false, dispatching: false
    });
  }
  var eventProto = {};
  ["type", "bubbles", "cancelable", "composed", "target",
   "currentTarget", "defaultPrevented", "timeStamp", "isTrusted"]
    .forEach(function (prop) {
      defGetter(eventProto, prop, function () {
        return brand(eventBrand, this, "Event.prototype." + prop)[prop];
      });
    });
  defGetter(eventProto, "srcElement", function () {
    return brand(eventBrand, this, "Event.prototype.srcElement").target;
  });
  defGetter(eventProto, "eventPhase", function () {
    return brand(eventBrand, this, "Event.prototype.eventPhase").phase;
  });
  Object.defineProperty(eventProto, "returnValue", {
    get: function () {
      return !brand(eventBrand, this,
        "Event.prototype.returnValue").defaultPrevented;
    },
    set: function (v) {
      var b = brand(eventBrand, this,
        "Event.prototype.returnValue");
      if (!v && b.cancelable) b.defaultPrevented = true;
    },
    enumerable: true, configurable: true
  });
  Object.defineProperty(eventProto, "cancelBubble", {
    get: function () {
      return brand(eventBrand, this,
        "Event.prototype.cancelBubble").stopProp;
    },
    set: function (v) {
      if (v) brand(eventBrand, this,
        "Event.prototype.cancelBubble").stopProp = true;
    },
    enumerable: true, configurable: true
  });
  defMethod(eventProto, "initEvent", function (type) {
    var b = brand(eventBrand, this, "Event.prototype.initEvent");
    if (b.dispatching) return;
    b.type = String(type);
    b.bubbles = !!arguments[1];
    b.cancelable = !!arguments[2];
    b.target = null;
    b.currentTarget = null;
    b.phase = 0;
    b.defaultPrevented = false;
    b.stopProp = false;
    b.stopImm = false;
  });
  defMethod(eventProto, "preventDefault", function () {
    var b = brand(eventBrand, this, "Event.prototype.preventDefault");
    if (b.cancelable) b.defaultPrevented = true;
  });
  defMethod(eventProto, "stopPropagation", function () {
    brand(eventBrand, this, "Event.prototype.stopPropagation").stopProp = true;
  });
  defMethod(eventProto, "stopImmediatePropagation", function () {
    var b = brand(eventBrand, this, "Event.prototype.stopImmediatePropagation");
    b.stopProp = true;
    b.stopImm = true;
  });
  defMethod(eventProto, "composedPath", function () {
    var b = brand(eventBrand, this, "Event.prototype.composedPath");
    return b.currentTarget ? [b.currentTarget] : (b.target ? [b.target] : []);
  });
  iface("Event", Event, eventProto);
  [["NONE", 0], ["CAPTURING_PHASE", 1], ["AT_TARGET", 2],
   ["BUBBLING_PHASE", 3]].forEach(function (pair) {
    Object.defineProperty(Event, pair[0], {
      value: pair[1], writable: false,
      enumerable: true, configurable: false
    });
  });

  function eventSubclass(name, initFn) {
    var brandMap = new WeakMap();
    function Ctor(type, options) {
      requireNew(this, Ctor, name);
      Event.call(this, type, options);
      // Event brand is keyed by `this`, already set; add extras
      brandMap.set(this, initFn(options || {}));
    }
    var proto = Object.create(eventProto);
    iface(name, Ctor, proto);
    Object.setPrototypeOf(Ctor, Event);
    return { ctor: Ctor, proto: proto, brand: brandMap };
  }
  var customEvent = eventSubclass("CustomEvent", function (o) {
    return { detail: o.detail === undefined ? null : o.detail };
  });
  defGetter(customEvent.proto, "detail", function () {
    return brand(customEvent.brand, this, "CustomEvent.prototype.detail").detail;
  });
  var CustomEvent = customEvent.ctor;
  var messageEvent = eventSubclass("MessageEvent", function (o) {
    return {
      data: o.data === undefined ? null : o.data,
      origin: o.origin === undefined ? "" : String(o.origin),
      lastEventId: o.lastEventId === undefined ? "" : String(o.lastEventId),
      source: o.source === undefined ? null : o.source,
      ports: o.ports ? o.ports.slice() : []
    };
  });
  ["data", "origin", "lastEventId", "source", "ports"].forEach(function (p) {
    defGetter(messageEvent.proto, p, function () {
      return brand(messageEvent.brand, this, "MessageEvent.prototype." + p)[p];
    });
  });
  var MessageEvent = messageEvent.ctor;
  var errorEvent = eventSubclass("ErrorEvent", function (o) {
    return {
      message: o.message === undefined ? "" : String(o.message),
      filename: o.filename === undefined ? "" : String(o.filename),
      lineno: o.lineno || 0, colno: o.colno || 0,
      error: o.error === undefined ? null : o.error
    };
  });
  ["message", "filename", "lineno", "colno", "error"].forEach(function (p) {
    defGetter(errorEvent.proto, p, function () {
      return brand(errorEvent.brand, this, "ErrorEvent.prototype." + p)[p];
    });
  });
  var ErrorEvent = errorEvent.ctor;
  var promiseRejectionEvent = eventSubclass("PromiseRejectionEvent",
    function (o) {
      return {
        promise: o.promise === undefined ? null : o.promise,
        reason: o.reason
      };
    });
  ["promise", "reason"].forEach(function (p) {
    defGetter(promiseRejectionEvent.proto, p, function () {
      return brand(promiseRejectionEvent.brand, this,
        "PromiseRejectionEvent.prototype." + p)[p];
    });
  });
  var PromiseRejectionEvent = promiseRejectionEvent.ctor;
  var closeEvent = eventSubclass("CloseEvent", function (o) {
    return {
      wasClean: !!o.wasClean, code: o.code || 0,
      reason: o.reason === undefined ? "" : String(o.reason)
    };
  });
  ["wasClean", "code", "reason"].forEach(function (p) {
    defGetter(closeEvent.proto, p, function () {
      return brand(closeEvent.brand, this, "CloseEvent.prototype." + p)[p];
    });
  });
  var CloseEvent = closeEvent.ctor;

  var targetBrand = new WeakMap();
  function initEventTarget(obj) {
    targetBrand.set(obj, { listeners: new Map(), handlers: new Map() });
  }
  function EventTarget() {
    requireNew(this, EventTarget, "EventTarget");
    initEventTarget(this);
  }
  var eventTargetProto = {};
  function listenerOptions(options) {
    if (typeof options === "boolean") return { capture: options, once: false, passive: false };
    options = options || {};
    return {
      capture: !!options.capture, once: !!options.once,
      passive: !!options.passive,
      signal: options.signal || null
    };
  }
  defMethod(eventTargetProto, "addEventListener",
    function (type, callback) {
      var options = arguments[2];
      var b = brand(targetBrand, this, "EventTarget.prototype.addEventListener");
      if (callback === null || callback === undefined) return;
      if (typeof callback !== "function" &&
          !(typeof callback === "object" && typeof callback.handleEvent === "function"))
        throw new TypeError("addEventListener: callback is not callable");
      type = String(type);
      var opts = listenerOptions(options);
      if (opts.signal) {
        if (opts.signal.aborted) return;
        var self = this;
        opts.signal.addEventListener("abort", function () {
          self.removeEventListener(type, callback, opts);
        }, { once: true });
      }
      var list = b.listeners.get(type);
      if (!list) { list = []; b.listeners.set(type, list); }
      for (var i = 0; i < list.length; i++) {
        if (list[i].callback === callback && list[i].capture === opts.capture)
          return; // duplicate registration is a no-op
      }
      list.push({ callback: callback, capture: opts.capture,
                  once: opts.once, passive: opts.passive });
    });
  defMethod(eventTargetProto, "removeEventListener",
    function (type, callback) {
      var options = arguments[2];
      var b = brand(targetBrand, this, "EventTarget.prototype.removeEventListener");
      var opts = listenerOptions(options);
      var list = b.listeners.get(String(type));
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].callback === callback && list[i].capture === opts.capture) {
          list.splice(i, 1);
          return;
        }
      }
    });
  // Listener exceptions do not stop dispatch (browser shape);
  // they surface as uncaught errors on a later task, matching
  // Node/Bun EventTarget behaviour (dispatch returns, then the
  // process fails) unless onerror preventDefault()s them.
  var pendingUncaught = [];
  defMethod(eventTargetProto, "dispatchEvent", function (event) {
    brand(targetBrand, this, "EventTarget.prototype.dispatchEvent");
    if (!(event instanceof Event))
      throw new TypeError("dispatchEvent: argument is not an Event");
    var eb = eventBrand.get(event);
    if (eb.dispatching)
      throw new DOMException("Event is already being dispatched", "InvalidStateError");
    eb.target = this;
    eb.currentTarget = this;
    eb.phase = 2;
    eb.dispatching = true;
    eb.stopProp = false;
    eb.stopImm = false;
    try {
      fireListeners(this, event);
    } finally {
      eb.currentTarget = null;
      eb.phase = 0;
      eb.dispatching = false;
    }
    return !eb.defaultPrevented;
  });
  function fireListeners(target, event) {
    var b = targetBrand.get(target);
    if (!b) return;
    var eb = eventBrand.get(event);
    var list = (b.listeners.get(eb.type) || []).slice();
    for (var i = 0; i < list.length; i++) {
      if (eb.stopImm) break;
      var entry = list[i];
      // skip listeners removed during dispatch
      var live = b.listeners.get(eb.type) || [];
      if (live.indexOf(entry) < 0) continue;
      if (entry.once) {
        var idx = live.indexOf(entry);
        if (idx >= 0) live.splice(idx, 1);
      }
      try {
        if (typeof entry.callback === "function")
          entry.callback.call(target, event);
        else
          entry.callback.handleEvent(event);
      } catch (e) {
        pendingUncaught.push(e);
      }
    }
    var handler = b.handlers.get(eb.type);
    if (handler && !eb.stopImm) {
      try { handler.call(target, event); }
      catch (e) { pendingUncaught.push(e); }
    }
  }
  iface("EventTarget", EventTarget, eventTargetProto);
  // on<event> handler property helper for EventTarget subclasses
  function defHandlerProp(proto, prop, type) {
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: true,
      get: function () {
        var b = brand(targetBrand, this, prop);
        return b.handlers.get(type) || null;
      },
      set: function (fn) {
        var b = brand(targetBrand, this, prop);
        if (typeof fn === "function") b.handlers.set(type, fn);
        else b.handlers.delete(type);
      }
    });
  }

  // Global scope is an EventTarget (self === globalThis).
  initEventTarget(globalThis);
  defGlobal("self", globalThis, true);
  ["addEventListener", "removeEventListener", "dispatchEvent"]
    .forEach(function (name) {
      defGlobal(name, function () {
        return eventTargetProto[name].apply(globalThis, arguments);
      }, true);
    });
  defHandlerProp(globalThis, "onerror", "error");
  defHandlerProp(globalThis, "onunhandledrejection", "unhandledrejection");
  defHandlerProp(globalThis, "onrejectionhandled", "rejectionhandled");
  defHandlerProp(globalThis, "onmessage", "message");

  function reportErrorFn(error) {
    var message = error instanceof Error ? error.message : String(error);
    var event = new ErrorEvent("error", {
      message: message, error: error, cancelable: true
    });
    var notPrevented = globalThis.dispatchEvent(event);
    if (notPrevented) consoleObj.error(error);
  }

  // ---- macrotask queue + timers + event loop step ----
  // Task kinds: timer, channel message, pending uncaught throw.
  // Fetch completions are polled each step.
  var taskQueue = [];       // {run: fn} ready macrotasks (FIFO)
  var timers = new Map();   // id -> timer record
  var nextTimerId = 1;
  var refdIdle = 0;         // open ref'd channels/ports (keep-alive)
  var fetchPending = new Map(); // id -> {resolve, reject, signal, onAbort}
  var loopError = null;
  // RT4 hooks, set by node_compat: shorter sleeps while stdin/
  // signals are being polled; process uncaughtException /
  // unhandledRejection listeners intercept the default report.
  var loopSleepCapMs = 1000;
  var nodeUncaughtHook = null;
  var nodeRejectionHook = null;

  function queueTask(run) { taskQueue.push(run); }

  // RT4: timers return Node-shaped Timeout objects (ref/unref/
  // hasRef/refresh, valueOf = id so clearTimeout(number) and
  // numeric coercion keep working). WinterTC says number, but
  // Node and Bun both return objects and this is the Node CLI.
  var timeoutBrand = new WeakMap();
  function Timeout() {
    throw new TypeError("Timeout is not constructable");
  }
  var timeoutProto = {};
  iface("Timeout", Timeout, timeoutProto);
  // Node Timeout has no Symbol.toStringTag and no own
  // valueOf: valueOf() returns the handle, while
  // Symbol.toPrimitive returns the numeric id.
  delete timeoutProto[Symbol.toStringTag];
  function timeoutRecord(self, what) {
    var rec = timeoutBrand.get(self);
    if (rec === undefined) throw new TypeError(what + ": illegal invocation");
    return rec;
  }
  function timeoutId(self, what) {
    return timeoutRecord(self, what).id;
  }
  // Node prototype order: refresh, unref, ref, hasRef, close
  defMethod(timeoutProto, "refresh", function () {
    var rec = timeoutRecord(this, "Timeout.prototype.refresh");
    if (!rec.cleared) {
      rec.due = nowUs() / 1000 + rec.delay;
      // refresh after firing reschedules; after clear it
      // does not (Node)
      timers.set(rec.id, rec);
    }
    return this;
  });
  defMethod(timeoutProto, "unref", function () {
    timeoutRecord(this, "Timeout.prototype.unref").refd = false;
    return this;
  });
  defMethod(timeoutProto, "ref", function () {
    timeoutRecord(this, "Timeout.prototype.ref").refd = true;
    return this;
  });
  defMethod(timeoutProto, "hasRef", function () {
    return timeoutRecord(this, "Timeout.prototype.hasRef").refd;
  });
  defMethod(timeoutProto, "close", function () {
    var rec = timeoutRecord(this, "Timeout.prototype.close");
    rec.cleared = true;
    timers.delete(rec.id);
    return this;
  });
  Object.defineProperty(timeoutProto, Symbol.toPrimitive, {
    value: function () { return timeoutId(this, "Timeout[Symbol.toPrimitive]"); },
    writable: true, configurable: true
  });
  function makeTimeout(record) {
    var obj = Object.create(timeoutProto);
    timeoutBrand.set(obj, record);
    return obj;
  }
  function setTimer(repeat, callback, delay, args) {
    if (typeof callback !== "function") {
      var err = new TypeError(
        'The "callback" argument must be of type function. ' +
        "Received " + nodeReceived(callback));
      err.code = "ERR_INVALID_ARG_TYPE";
      throw err;
    }
    delay = Number(delay);
    if (!isFinite(delay) || delay < 0) delay = 0;
    if (delay > 2147483647) delay = 1; // Node TimeoutOverflow shape
    var id = nextTimerId++;
    var record = {
      id: id, repeat: repeat, callback: callback, args: args,
      delay: delay, due: nowUs() / 1000 + delay, refd: true
    };
    timers.set(id, record);
    // Node invokes the callback with the Timeout handle as
    // `this` (strict callbacks included)
    record.obj = makeTimeout(record);
    return record.obj;
  }
  function setTimeoutFn(callback, delay) {
    return setTimer(false, callback, delay, [].slice.call(arguments, 2));
  }
  function setIntervalFn(callback, delay) {
    return setTimer(true, callback, delay, [].slice.call(arguments, 2));
  }
  function clearTimer(id) {
    if (id !== null && typeof id === "object") {
      var rec = timeoutBrand.get(id);
      if (rec !== undefined) {
        rec.cleared = true;
        timers.delete(rec.id);
        return;
      }
    }
    var byId = timers.get(Number(id));
    if (byId) byId.cleared = true;
    timers.delete(Number(id));
  }
  // Internal unref'd timer (AbortSignal.timeout): does not by
  // itself keep the loop alive, matching Node/Bun.
  function setTimeoutUnref(callback, delay) {
    var t = setTimer(false, callback, delay, []);
    timeoutBrand.get(t).refd = false;
    return t;
  }

  function pollFetch() {
    var progressed = false;
    fetchPending.forEach(function (entry, id) {
      var json = host(9004, id, "", "", true);
      if (json === null || json === undefined) return;
      fetchPending.delete(id);
      progressed = true;
      var result;
      try { result = JSON.parse(json); }
      catch (e) { entry.reject(new TypeError("fetch failed")); return; }
      entry.settle(result);
    });
    return progressed;
  }

  function hasRefdWork() {
    if (taskQueue.length || pendingUncaught.length || fetchPending.size)
      return true;
    var found = false;
    timers.forEach(function (t) { if (t.refd) found = true; });
    return found || refdIdle > 0;
  }
  function nextDeadlineMs() {
    var now = nowUs() / 1000;
    var next = Infinity;
    timers.forEach(function (t) {
      if (t.due < next) next = t.due;
    });
    if (fetchPending.size) next = Math.min(next, now + 2);
    if (next === Infinity) return refdIdle > 0 ? 1000 : -1;
    return Math.max(0, next - now);
  }

  // One macrotask. Called by cli.tok through a captured handle;
  // the engine drains microtasks after each call.
  function loopStep() {
    // fetch completions settle promises (microtasks drain after)
    if (fetchPending.size && pollFetch()) return 1;
    if (pendingUncaught.length) {
      var error = pendingUncaught.shift();
      if (nodeUncaughtHook && nodeUncaughtHook(error)) return 1;
      var message = error instanceof Error ? error.message : String(error);
      var event = new ErrorEvent("error", {
        message: message, error: error, cancelable: true
      });
      if (globalThis.dispatchEvent(event)) {
        printUncaught(error);
        return 2;
      }
      return 1;
    }
    if (taskQueue.length) {
      var run = taskQueue.shift();
      try { run(); }
      catch (e) { pendingUncaught.push(e); }
      return 1;
    }
    var now = nowUs() / 1000;
    var due = null;
    timers.forEach(function (t) {
      if (t.due <= now && (!due || t.due < due.due ||
          (t.due === due.due && t.id < due.id))) due = t;
    });
    if (due) {
      if (due.repeat) {
        due.due = now + Math.max(due.delay, 1);
        // skip missed beats instead of bursting (Node shape)
        if (due.due <= now) due.due = now + 1;
      } else {
        timers.delete(due.id);
      }
      try { due.callback.apply(due.obj, due.args); }
      catch (e) { pendingUncaught.push(e); }
      return 1;
    }
    if (!hasRefdWork()) return 0;
    var wait = nextDeadlineMs();
    if (wait < 0) return 0;
    sleepMs(Math.min(wait, loopSleepCapMs));
    return 1;
  }
  function printUncaught(error) {
    if (error instanceof Error)
      engineConsole.error("Uncaught " + error.name + ": " + error.message);
    else
      engineConsole.error("Uncaught " + inspect(error, 2));
  }
  // Engine hooks (js.tok reportUnhandled / promiseThen): fire
  // the WinterTC events; truthy return = preventDefault()ed.
  function fireUnhandledRejection(reason, promise) {
    if (nodeRejectionHook && nodeRejectionHook(reason, promise))
      return true;
    var event = new PromiseRejectionEvent("unhandledrejection", {
      promise: promise, reason: reason, cancelable: true
    });
    return !globalThis.dispatchEvent(event);
  }
  function fireRejectionHandled(reason, promise) {
    var event = new PromiseRejectionEvent("rejectionhandled", {
      promise: promise, reason: undefined
    });
    globalThis.dispatchEvent(event);
    return true;
  }

  // ---- UTF-8 / text encoding ----
  function utf8Encode(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var cp = str.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
      if (cp < 0x80) bytes.push(cp);
      else if (cp < 0x800) {
        bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      } else if (cp < 0x10000) {
        bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63),
                   0x80 | (cp & 63));
      } else {
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63),
                   0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
    }
    return bytes;
  }
  // Returns {text, consumed}; incomplete trailing sequence is
  // left unconsumed when `stream` is true. WHATWG UTF-8
  // decoder: invalid sequences yield one U+FFFD per maximal
  // subpart (a lead byte plus its valid continuations), and
  // the first invalid byte is reprocessed.
  function utf8Decode(bytes, fatal, stream, ignoreBOM) {
    var parts = [];
    var out = "";
    var i = 0;
    if (!ignoreBOM && bytes.length >= 3 &&
        bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) i = 3;
    var needed = 0, seen = 0, cp = 0, lower = 0x80, upper = 0xbf;
    var seqStart = i;
    function fail() {
      if (fatal)
        throw new TypeError(
          "The encoded data was not valid for encoding utf-8");
      out += "\ufffd";
    }
    while (i < bytes.length) {
      if (out.length >= 8192) { parts.push(out); out = ""; }
      var byte = bytes[i];
      if (needed === 0) {
        if (byte < 0x80) {
          var runEnd = i + 1;
          var runMax = Math.min(bytes.length, i + 8192);
          while (runEnd < runMax && bytes[runEnd] < 0x80) runEnd++;
          if (out) { parts.push(out); out = ""; }
          parts.push(String.fromCharCode.apply(null,
            bytes.slice(i, runEnd)));
          i = runEnd;
          continue;
        }
        seqStart = i;
        if (byte >= 0xc2 && byte <= 0xdf) {
          needed = 1; cp = byte & 0x1f;
        } else if (byte >= 0xe0 && byte <= 0xef) {
          if (byte === 0xe0) lower = 0xa0;
          if (byte === 0xed) upper = 0x9f;
          needed = 2; cp = byte & 0x0f;
        } else if (byte >= 0xf0 && byte <= 0xf4) {
          if (byte === 0xf0) lower = 0x90;
          if (byte === 0xf4) upper = 0x8f;
          needed = 3; cp = byte & 0x07;
        } else {
          fail();
          i++;
          continue;
        }
        i++;
        continue;
      }
      if (byte < lower || byte > upper) {
        // maximal subpart ends before this byte; reprocess it
        needed = 0; seen = 0; cp = 0; lower = 0x80; upper = 0xbf;
        fail();
        continue;
      }
      lower = 0x80; upper = 0xbf;
      cp = (cp << 6) | (byte & 0x3f);
      seen++;
      i++;
      if (seen === needed) {
        out += String.fromCodePoint(cp);
        needed = 0; seen = 0; cp = 0;
      }
    }
    if (needed !== 0) {
      if (stream) {
        parts.push(out);
        return { text: parts.join(""), consumed: seqStart };
      }
      fail();
    }
    parts.push(out);
    return { text: parts.join(""), consumed: i };
  }
  var WIN1252_HIGH = [
    0x20ac, 0x0081, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021,
    0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x008d, 0x017d, 0x008f,
    0x0090, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
    0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x009d, 0x017e, 0x0178
  ];
  var textEncoderBrand = new WeakMap();
  function TextEncoder() {
    if (!(this instanceof TextEncoder))
      throw new TypeError(
        "Class constructor TextEncoder cannot be invoked " +
        "without 'new'");
    textEncoderBrand.set(this, true);
  }
  function textEncoderThis(self) {
    if (!textEncoderBrand.has(self))
      throw new TypeError(
        'Value of "this" must be of type TextEncoder');
  }
  var textEncoderProto = {};
  // Node exposes these prototype members as enumerable
  Object.defineProperty(textEncoderProto, "encoding", {
    get: function () { textEncoderThis(this); return "utf-8"; },
    enumerable: true, configurable: true
  });
  Object.defineProperty(textEncoderProto, "encode", {
    value: function () {
      var input = arguments[0];
      textEncoderThis(this);
      return new Uint8Array(
        utf8Encode(input === undefined ? "" : String(input)));
    },
    writable: true, enumerable: true, configurable: true
  });
  Object.defineProperty(textEncoderProto, "encodeInto", {
    value: function (source, destination) {
      textEncoderThis(this);
      if (!isTypedArray(destination) ||
          destination[Symbol.toStringTag] !== "Uint8Array")
        throw new TypeError(
          "encodeInto: destination is not a Uint8Array");
      source = String(source);
      var bytes = utf8Encode(source);
      var written = Math.min(bytes.length, destination.length);
      while (written > 0 && written < bytes.length &&
             (bytes[written] & 0xc0) === 0x80) written--;
      for (var i = 0; i < written; i++) destination[i] = bytes[i];
      var read = utf8Decode(bytes.slice(0, written), false,
                            false, true).text.length;
      return { read: read, written: written };
    },
    writable: true, enumerable: true, configurable: true
  });
  [["encoding", "get encoding"], ["encode", "encode"],
   ["encodeInto", "encodeInto"]].forEach(function (pair) {
    var d = Object.getOwnPropertyDescriptor(textEncoderProto, pair[0]);
    try {
      Object.defineProperty(d.get || d.value, "name",
        { value: pair[1], configurable: true });
    } catch (e) {}
  });
  iface("TextEncoder", TextEncoder, textEncoderProto);

  var textDecoderBrand = new WeakMap();
  // Only utf-8 / utf-16le / utf-16be / windows-1252 are
  // implemented; other WHATWG encodings (shift_jis, gbk,
  // iso-8859-2, ...) throw the same RangeError shape with
  // the label as given (replacement labels report
  // "replacement", as Node does).
  var DECODER_LABELS = {
    "utf-8": "utf-8", "utf8": "utf-8", "unicode-1-1-utf-8": "utf-8",
    "unicode11utf8": "utf-8", "unicode20utf8": "utf-8",
    "x-unicode20utf8": "utf-8",
    "utf-16le": "utf-16le", "utf-16": "utf-16le",
    "iso-10646-ucs-2": "utf-16le", "ucs-2": "utf-16le",
    "unicode": "utf-16le", "unicodefeff": "utf-16le",
    "csunicode": "utf-16le",
    "utf-16be": "utf-16be", "unicodefffe": "utf-16be",
    "windows-1252": "windows-1252", "iso-8859-1": "windows-1252",
    "latin1": "windows-1252", "l1": "windows-1252",
    "us-ascii": "windows-1252", "ascii": "windows-1252",
    "ansi_x3.4-1968": "windows-1252",
    "iso-ir-100": "windows-1252", "csisolatin1": "windows-1252",
    "iso8859-1": "windows-1252", "iso88591": "windows-1252",
    "iso_8859-1": "windows-1252", "iso_8859-1:1987": "windows-1252",
    "cp819": "windows-1252", "ibm819": "windows-1252",
    "x-cp1252": "windows-1252"
  };
  var REPLACEMENT_LABELS = {
    "csiso2022kr": 1, "hz-gb-2312": 1, "iso-2022-cn": 1,
    "iso-2022-cn-ext": 1, "replacement": 1
  };
  function TextDecoder() {
    if (!(this instanceof TextDecoder))
      throw new TypeError(
        "Class constructor TextDecoder cannot be invoked " +
        "without 'new'");
    var label = arguments[0], options = arguments[1];
    var rawLabel = label === undefined ? "utf-8" : String(label);
    var encoding = DECODER_LABELS[rawLabel.trim().toLowerCase()];
    if (!encoding)
      throw new RangeError(
        'The "' + (REPLACEMENT_LABELS[rawLabel.trim().toLowerCase()]
          ? "replacement" : rawLabel) +
        '" encoding is not supported');
    checkOptionsObject(options);
    options = options || {};
    var fatal = !!options.fatal;
    var ignoreBOM = !!options.ignoreBOM;
    textDecoderBrand.set(this, {
      encoding: encoding, fatal: fatal,
      ignoreBOM: ignoreBOM, pending: [], pendingUnit: -1
    });
  }
  function textDecoderThis(self) {
    var b = textDecoderBrand.get(self);
    if (b === undefined)
      throw new TypeError(
        'Value of "this" must be of type TextDecoder');
    return b;
  }
  var textDecoderProto = {};
  // Node order/enumerability: decode, encoding, fatal, ignoreBOM
  Object.defineProperty(textDecoderProto, "decode", {
    value: function () {
      var input = arguments[0], options = arguments[1];
      var b = textDecoderThis(this);
      checkOptionsObject(options);
      var stream = !!(options && options.stream);
      var bytes = b.pending;
      b.pending = [];
      if (input !== undefined) {
        if (!isArrayBuffer(input) && !isTypedArray(input) &&
            !(input !== null && typeof input === "object" &&
              dataViewBrand.has(input)))
          throw new TypeError(
            'The "list" argument must be an instance of ' +
            "SharedArrayBuffer, ArrayBuffer or ArrayBufferView.");
        bytes = bytes.concat(toBytes(input, "TextDecoder.decode"));
      }
      if (b.encoding === "utf-8") {
        var r = utf8Decode(bytes, b.fatal, stream, b.ignoreBOM);
        if (stream) b.pending = bytes.slice(r.consumed);
        return r.text;
      }
      if (b.encoding === "windows-1252") {
        var wparts = [];
        var wunits = [];
        for (var i = 0; i < bytes.length; i++) {
          var byte = bytes[i];
          wunits.push(byte >= 0x80 && byte < 0xa0
            ? WIN1252_HIGH[byte - 0x80] : byte);
          if (wunits.length >= 8192) {
            wparts.push(String.fromCharCode.apply(null, wunits));
            wunits = [];
          }
        }
        wparts.push(String.fromCharCode.apply(null, wunits));
        return wparts.join("");
      }
      // utf-16le / utf-16be: lone surrogates are U+FFFD (or
      // fatal); a trailing lead surrogate is held when
      // streaming, as is a trailing odd byte.
      var le = b.encoding === "utf-16le";
      var start = 0;
      if (!b.ignoreBOM && bytes.length >= 2 && b.pendingUnit < 0) {
        if (le && bytes[0] === 0xff && bytes[1] === 0xfe) start = 2;
        if (!le && bytes[0] === 0xfe && bytes[1] === 0xff) start = 2;
      }
      var units = [];
      if (b.pendingUnit >= 0) units.push(b.pendingUnit);
      b.pendingUnit = -1;
      var end = bytes.length;
      if (stream && (end - start) % 2 === 1) {
        b.pending = [bytes[end - 1]];
        end--;
      }
      for (var k = start; k + 1 < end; k += 2)
        units.push(le ? bytes[k] | (bytes[k + 1] << 8)
                      : (bytes[k] << 8) | bytes[k + 1]);
      var outUnits = [];
      for (var u = 0; u < units.length; u++) {
        var unit = units[u];
        if (unit >= 0xd800 && unit <= 0xdbff) {
          var next = u + 1 < units.length ? units[u + 1] : -1;
          if (next >= 0xdc00 && next <= 0xdfff) {
            outUnits.push(unit, next);
            u++;
          } else if (next < 0 && stream) {
            b.pendingUnit = unit;
          } else {
            if (b.fatal)
              throw new TypeError(
                "The encoded data was not valid for encoding " +
                b.encoding);
            outUnits.push(0xfffd);
          }
        } else if (unit >= 0xdc00 && unit <= 0xdfff) {
          if (b.fatal)
            throw new TypeError(
              "The encoded data was not valid for encoding " +
              b.encoding);
          outUnits.push(0xfffd);
        } else {
          outUnits.push(unit);
        }
      }
      if ((end - start) % 2 === 1) {
        if (b.fatal)
          throw new TypeError(
            "The encoded data was not valid for encoding " +
            b.encoding);
        outUnits.push(0xfffd);
      }
      var text = "";
      for (var w = 0; w < outUnits.length; w += 8192)
        text += String.fromCharCode.apply(null,
          outUnits.slice(w, w + 8192));
      return text;
    },
    writable: true, enumerable: true, configurable: true
  });
  ["encoding", "fatal", "ignoreBOM"].forEach(function (prop) {
    Object.defineProperty(textDecoderProto, prop, {
      get: function () { return textDecoderThis(this)[prop]; },
      enumerable: true, configurable: true
    });
  });
  [["decode", "decode"], ["encoding", "get encoding"],
   ["fatal", "get fatal"], ["ignoreBOM", "get ignoreBOM"]
  ].forEach(function (pair) {
    var d = Object.getOwnPropertyDescriptor(textDecoderProto, pair[0]);
    try {
      Object.defineProperty(d.get || d.value, "name",
        { value: pair[1], configurable: true });
    } catch (e) {}
  });
  iface("TextDecoder", TextDecoder, textDecoderProto);

  // ---- ArrayBuffer / DataView / typed arrays ----
  // Storage: small buffers (< 64 KiB) are a JS byte array
  // (packed doubles); large buffers are native mmap via
  // the __tokBytes bridge (wasm_jit.tok nbOp). The byte
  // array alone trapped the engine at ~1 MiB (dv pool
  // doubling growth past CAP_DBL), capping wasm linear
  // memory there; native buffers make memory.grow to
  // 16 MiB+ (tokc.wasm: ~39 MiB) ordinary. Brand:
  // {bytes:[]|null, nb:handle, len, detached, max}.
  var bufferBrand = new WeakMap();
  var tokBytes = typeof globalThis.__tokBytes === "function"
    ? globalThis.__tokBytes : null;
  if (tokBytes) delete globalThis.__tokBytes;
  var NB_THRESHOLD = 65536;
  function bufMake(len, max) {
    if (len >= NB_THRESHOLD && tokBytes) {
      var h = tokBytes(0, len);
      if (h < 0)
        throw new RangeError("Invalid array buffer length");
      return { bytes: null, nb: h, len: len,
               detached: false, max: max };
    }
    if (len >= 1048576)
      throw new RangeError("Invalid array buffer length");
    // Push-built so the array stays packed-double: the
    // tok-wasm bridge bulk-copies this region directly.
    var bytes = [];
    for (var i = 0; i < len; i++) bytes.push(0);
    return { bytes: bytes, nb: 0, len: len,
             detached: false, max: max };
  }
  function bufLen(b) { return b.detached ? 0 : b.len; }
  // View bounds (round 115): a view is invalid when its
  // buffer is detached or a fixed-length view falls out of
  // bounds after a resizable shrink; Node/V8 reports both
  // with the "detached ArrayBuffer" wording. Length-
  // tracking views (length argument omitted on a resizable
  // buffer) follow the buffer size instead.
  function viewOOB(internal) {
    var b = bufferBrand.get(internal.buffer);
    if (b.detached) return true;
    if (internal.tracking) return internal.byteOffset > b.len;
    return internal.byteOffset +
      internal.length * internal.size > b.len;
  }
  function viewByteLen(internal) {
    if (viewOOB(internal)) return 0;
    var b = bufferBrand.get(internal.buffer);
    if (internal.tracking)
      return Math.floor((b.len - internal.byteOffset) /
                        internal.size) * internal.size;
    return internal.length * internal.size;
  }
  function validateView(internal, method) {
    if (viewOOB(internal))
      throw new TypeError("Cannot perform %TypedArray%." +
        "prototype." + method + " on a detached ArrayBuffer");
    return viewLength(internal);
  }
  // A native handle can go stale across a Pluto startup
  // snapshot restore (registry freed + generation bumped;
  // prelude-created buffers ride the snapshot). Reallocate
  // zeroed at the recorded length instead of dangling.
  function bufEnsure(b) {
    if (b.nb && tokBytes && tokBytes(9, b.nb) < 0) {
      var h = tokBytes(0, b.len);
      if (h < 0)
        throw new RangeError("Invalid array buffer length");
      b.nb = h;
    }
  }
  function bufGet(b, i) {
    if (b.bytes) return b.bytes[i];
    bufEnsure(b);
    var v = tokBytes(2, b.nb, i);
    return v < 0 ? 0 : v;
  }
  function bufSet(b, i, v) {
    if (b.bytes) { b.bytes[i] = v & 255; return; }
    bufEnsure(b);
    tokBytes(3, b.nb, i, v & 255);
  }
  function bufSliceArray(b, from, to) {
    if (b.bytes) return b.bytes.slice(from, to);
    bufEnsure(b);
    var out = [];
    if (tokBytes(7, b.nb, from, to - from, 0, 0, out) < 0)
      throw new RangeError(
        "buffer too large to copy into a JS array " +
        "(tok-js partial)");
    return out;
  }
  function bufWriteArray(b, off, arr, srcOff, n) {
    if (b.bytes) {
      for (var i = 0; i < n; i++)
        b.bytes[off + i] = arr[srcOff + i] & 255;
      return;
    }
    bufEnsure(b);
    tokBytes(8, b.nb, off, srcOff, n, 0, arr);
  }
  function bufCopy(dstB, dstOff, srcB, srcOff, n) {
    if (n <= 0) return;
    if (!dstB.bytes && !srcB.bytes) {
      bufEnsure(dstB); bufEnsure(srcB);
      tokBytes(5, dstB.nb, dstOff, srcB.nb, srcOff, n);
      return;
    }
    var tmp = bufSliceArray(srcB, srcOff, srcOff + n);
    bufWriteArray(dstB, dstOff, tmp, 0, n);
  }
  function bufDetach(b) {
    if (b.nb && tokBytes) tokBytes(1, b.nb);
    b.nb = 0;
    b.bytes = [];
    b.len = 0;
    b.detached = true;
  }
  function bufResize(b, newLen) {
    var oldLen = b.len;
    var keep = Math.min(oldLen, newLen);
    var fresh = bufMake(newLen, b.max);
    bufCopy(fresh, 0, b, 0, keep);
    if (b.nb && tokBytes) tokBytes(1, b.nb);
    b.bytes = fresh.bytes;
    b.nb = fresh.nb;
    b.len = newLen;
  }
  function bufReadFloat(b, off, size, le) {
    return readFloat(bufSliceArray(b, off, off + size),
                     0, size, le);
  }
  function bufWriteFloat(b, off, value, size, le) {
    var tmp = [];
    for (var i = 0; i < size; i++) tmp.push(0);
    writeFloat(tmp, 0, value, size, le);
    bufWriteArray(b, off, tmp, 0, size);
  }
  // tok-wasm memory sync hook: the wasm family captures +
  // deletes this before user code runs. Returns the JS
  // byte array (small memory) or the native handle number
  // (large memory); the bridge bulk-copies either in Tok.
  globalThis.__tokWasmBytes = function (buffer) {
    var b = bufferBrand.get(buffer);
    if (!b || b.detached) return null;
    bufEnsure(b);
    return b.nb ? b.nb : b.bytes;
  };
  function ArrayBuffer(length, options) {
    requireNew(this, ArrayBuffer, "ArrayBuffer");
    length = toIntegerOrInfinity(length === undefined ? 0 : length);
    if (length < 0 || length > 2147483647)
      throw new RangeError("Invalid array buffer length");
    var max = null;
    if (options && options.maxByteLength !== undefined) {
      max = toIntegerOrInfinity(options.maxByteLength);
      if (max < length) throw new RangeError("maxByteLength < byteLength");
    }
    bufferBrand.set(this, bufMake(length, max));
  }
  var arrayBufferProto = {};
  defGetter(arrayBufferProto, "byteLength", function () {
    var b = brand(bufferBrand, this, "ArrayBuffer.prototype.byteLength");
    return bufLen(b);
  });
  defGetter(arrayBufferProto, "detached", function () {
    return brand(bufferBrand, this, "ArrayBuffer.prototype.detached").detached;
  });
  defGetter(arrayBufferProto, "maxByteLength", function () {
    var b = brand(bufferBrand, this, "ArrayBuffer.prototype.maxByteLength");
    return b.detached ? 0 : (b.max === null ? b.len : b.max);
  });
  defGetter(arrayBufferProto, "resizable", function () {
    return brand(bufferBrand, this, "ArrayBuffer.prototype.resizable").max !== null;
  });
  defMethod(arrayBufferProto, "slice", function slice(begin, end) {
    var b = brand(bufferBrand, this, "ArrayBuffer.prototype.slice");
    if (b.detached)
      throw new TypeError("Cannot perform ArrayBuffer." +
        "prototype.slice on a detached ArrayBuffer");
    var len = b.len;
    var from = clampIndex(toIntegerOrInfinity(
      begin === undefined ? 0 : begin), len);
    var to = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    if (b.detached)
      throw new TypeError("Cannot perform ArrayBuffer." +
        "prototype.slice on a detached ArrayBuffer");
    var out = new ArrayBuffer(Math.max(to - from, 0));
    bufCopy(bufferBrand.get(out), 0, b, from,
            Math.max(to - from, 0));
    return out;
  });
  defMethod(arrayBufferProto, "resize", function resize(newLength) {
    var b = brand(bufferBrand, this, "ArrayBuffer.prototype.resize");
    if (b.max === null)
      throw new TypeError("Method ArrayBuffer.prototype." +
        "resize called on incompatible receiver #<ArrayBuffer>");
    if (b.detached)
      throw new TypeError("Cannot perform ArrayBuffer." +
        "prototype.resize on a detached ArrayBuffer");
    newLength = toIntegerOrInfinity(newLength);
    if (b.detached)
      throw new TypeError("Cannot perform ArrayBuffer." +
        "prototype.resize on a detached ArrayBuffer");
    if (newLength < 0 || newLength > b.max)
      throw new RangeError("Invalid array buffer length");
    bufResize(b, newLength);
  });
  function bufferTransfer(self, newLength, fixed, name) {
    var b = brand(bufferBrand, self,
                  "ArrayBuffer.prototype." + name);
    var len = newLength === undefined ? null :
      toIntegerOrInfinity(newLength);
    if (len !== null && len < 0)
      throw new RangeError("Invalid array buffer length");
    if (b.detached)
      throw new TypeError("Cannot perform ArrayBuffer." +
        "prototype." + name + " on a detached ArrayBuffer");
    if (len === null) len = b.len;
    if (!fixed && b.max !== null && len > b.max)
      throw new RangeError("Invalid array buffer length");
    var out = !fixed && b.max !== null
      ? new ArrayBuffer(len, { maxByteLength: b.max })
      : new ArrayBuffer(len);
    bufCopy(bufferBrand.get(out), 0, b, 0,
            Math.min(len, b.len));
    bufDetach(b);
    return out;
  }
  defMethod(arrayBufferProto, "transfer", function transfer() {
    return bufferTransfer(this, arguments[0], false, "transfer");
  });
  defMethod(arrayBufferProto, "transferToFixedLength",
    function transferToFixedLength() {
      return bufferTransfer(this, arguments[0], true,
                            "transferToFixedLength");
    });
  iface("ArrayBuffer", ArrayBuffer, arrayBufferProto);
  defSpecies(ArrayBuffer);
  ArrayBuffer.isView = function isView(v) {
    return isTypedArray(v) || dataViewBrand.has(v);
  };
  function isArrayBuffer(v) { return bufferBrand.has(v); }
  function bufferFromBytes(bytes) {
    var buf = new ArrayBuffer(bytes.length);
    bufWriteArray(bufferBrand.get(buf), 0, bytes, 0,
                  bytes.length);
    return buf;
  }
  // Any BufferSource -> plain byte array copy.
  // BufferSource -> byte copy. Detached / out-of-bounds
  // sources read as empty (TextDecoder, fetch body,
  // digest, Buffer.from(view)); Blob parts and
  // Buffer.from(buffer) throw instead, at their call sites.
  function toBytes(input, what) {
    if (isArrayBuffer(input)) {
      var b = bufferBrand.get(input);
      if (b.detached) return [];
      return bufSliceArray(b, 0, b.len);
    }
    if (isTypedArray(input) || dataViewBrand.has(input)) {
      var view = viewBrand.get(input);
      var vb = bufferBrand.get(view.buffer);
      if (viewOOB(view)) return [];
      return bufSliceArray(vb, view.byteOffset,
                           view.byteOffset + viewByteLen(view));
    }
    throw new TypeError(what + ": argument is not a BufferSource");
  }

  var viewBrand = new WeakMap(); // view (proxy + target) -> internal
  function isTypedArray(v) {
    var internal = (v !== null && typeof v === "object") ?
      viewBrand.get(v) : undefined;
    return !!internal && internal.kind !== "DataView";
  }
  var TYPED_KINDS = {
    Int8Array: { size: 1, convert: function (v) { return (Number(v) << 24) >> 24; } },
    Uint8Array: { size: 1, convert: function (v) { return Number(v) & 255; } },
    Uint8ClampedArray: { size: 1, convert: function (v) {
      v = Number(v);
      if (Number.isNaN(v)) return 0;
      if (v <= 0) return 0;
      if (v >= 255) return 255;
      // ToUint8Clamp rounds half to even, not half up:
      // 0.5->0, 1.5->2, 2.5->2, 254.5->254 (Test262
      // TypedArray clamp conversion).
      var f = Math.floor(v);
      if (v - f > 0.5) return f + 1;
      if (v - f < 0.5) return f;
      return f % 2 === 0 ? f : f + 1;
    } },
    Int16Array: { size: 2, convert: function (v) { return (Number(v) << 16) >> 16; } },
    Uint16Array: { size: 2, convert: function (v) { return Number(v) & 65535; } },
    Int32Array: { size: 4, convert: function (v) { return Number(v) | 0; } },
    Uint32Array: { size: 4, convert: function (v) { return Number(v) >>> 0; } },
    Float16Array: { size: 2, convert: function (v) { return Math.f16round(Number(v)); } },
    Float32Array: { size: 4, convert: function (v) { return fround32(v); } },
    Float64Array: { size: 8, convert: function (v) { return Number(v); } },
    BigInt64Array: { size: 8, bigint: true,
      convert: function (v) { return BigInt.asIntN(64, BigInt(v)); } },
    BigUint64Array: { size: 8, bigint: true,
      convert: function (v) { return BigInt.asUintN(64, BigInt(v)); } }
  };
  function readElement(internal, index) {
    var b = bufferBrand.get(internal.buffer);
    var off = internal.byteOffset + index * internal.size;
    var name = internal.kind;
    if (name === "Int8Array") return (bufGet(b, off) << 24) >> 24;
    if (name === "Uint8Array" || name === "Uint8ClampedArray")
      return bufGet(b, off);
    if (name === "Int16Array")
      return ((bufGet(b, off) | (bufGet(b, off + 1) << 8)) << 16) >> 16;
    if (name === "Uint16Array")
      return bufGet(b, off) | (bufGet(b, off + 1) << 8);
    if (name === "Int32Array")
      return bufGet(b, off) | (bufGet(b, off + 1) << 8) |
        (bufGet(b, off + 2) << 16) | (bufGet(b, off + 3) << 24);
    if (name === "Uint32Array")
      return (bufGet(b, off) | (bufGet(b, off + 1) << 8) |
        (bufGet(b, off + 2) << 16) |
        (bufGet(b, off + 3) << 24)) >>> 0;
    if (name === "Float16Array" || name === "Float32Array" ||
        name === "Float64Array")
      return bufReadFloat(b, off, internal.size, true);
    // BigInt kinds
    var v = 0n;
    for (var i = 7; i >= 0; i--)
      v = (v << 8n) | BigInt(bufGet(b, off + i));
    return name === "BigInt64Array" ? BigInt.asIntN(64, v) : v;
  }
  function writeElement(internal, index, value) {
    var b = bufferBrand.get(internal.buffer);
    var off = internal.byteOffset + index * internal.size;
    var name = internal.kind;
    var converted = TYPED_KINDS[name].convert(value);
    if (internal.size === 1) { bufSet(b, off, converted); return; }
    if (name === "Float16Array" || name === "Float32Array" ||
        name === "Float64Array") {
      bufWriteFloat(b, off, converted, internal.size, true);
      return;
    }
    if (TYPED_KINDS[name].bigint) {
      var bv = BigInt.asUintN(64, converted);
      for (var i = 0; i < 8; i++) {
        bufSet(b, off + i, Number(bv & 255n));
        bv >>= 8n;
      }
      return;
    }
    var uv = converted >>> 0;
    for (var j = 0; j < internal.size; j++) {
      bufSet(b, off + j, uv & 255);
      uv >>>= 8;
    }
  }
  // IEEE-754 via bit decomposition (no native DataView to lean on)
  // Round to nearest, ties to even (IEEE 754 default;
  // Math.round ties up, which mis-rounds exact f32 ties
  // like 16777217 -> 16777218 instead of 16777216; RT3).
  function roundTiesEven(x) {
    var f = Math.floor(x);
    var diff = x - f;
    if (diff < 0.5) return f;
    if (diff > 0.5) return f + 1;
    return f % 2 === 0 ? f : f + 1;
  }
  function readFloat(bytes, off, size, littleEndian) {
    var bits = 0n;
    if (littleEndian) {
      for (var i = size - 1; i >= 0; i--)
        bits = (bits << 8n) | BigInt(bytes[off + i]);
    } else {
      for (var j = 0; j < size; j++)
        bits = (bits << 8n) | BigInt(bytes[off + j]);
    }
    var expBits = size === 2 ? 5 : size === 4 ? 8 : 11;
    var fracBits = size === 2 ? 10 : size === 4 ? 23 : 52;
    var sign = (bits >> BigInt(size * 8 - 1)) & 1n;
    var exp = Number((bits >> BigInt(fracBits)) &
      ((1n << BigInt(expBits)) - 1n));
    var frac = bits & ((1n << BigInt(fracBits)) - 1n);
    var bias = (1 << (expBits - 1)) - 1;
    var value;
    if (exp === (1 << expBits) - 1) {
      value = frac === 0n ? Infinity : NaN;
    } else if (exp === 0) {
      value = Number(frac) / Math.pow(2, fracBits) *
        Math.pow(2, 1 - bias);
    } else {
      value = (1 + Number(frac) / Math.pow(2, fracBits)) *
        Math.pow(2, exp - bias);
    }
    return sign ? -value : value;
  }
  function writeFloat(bytes, off, value, size, littleEndian) {
    var expBits = size === 2 ? 5 : size === 4 ? 8 : 11;
    var fracBits = size === 2 ? 10 : size === 4 ? 23 : 52;
    var bias = (1 << (expBits - 1)) - 1;
    var sign = (value < 0 || sameValue(value, -0)) ? 1n : 0n;
    var abs = Math.abs(value);
    var exp, frac;
    if (Number.isNaN(value)) {
      exp = (1 << expBits) - 1;
      frac = 1n << BigInt(fracBits - 1);
      sign = 0n;
    } else if (abs === Infinity) {
      exp = (1 << expBits) - 1;
      frac = 0n;
    } else if (abs === 0) {
      exp = 0; frac = 0n;
    } else {
      var e = Math.floor(Math.log2(abs));
      var minNormal = Math.pow(2, 1 - bias);
      if (abs < minNormal) {
        exp = 0;
        frac = BigInt(roundTiesEven(abs / minNormal *
          Math.pow(2, fracBits)));
        if (frac >= (1n << BigInt(fracBits))) { exp = 1; frac = 0n; }
      } else {
        // Math.log2 can round up at exact powers of two
        // (log2(2^63 - 1024) === 63), which would shift the
        // exponent and zero the fraction: renormalise so
        // abs / 2^e is in [1, 2), then the scaled mantissa
        // is an exact integer for f64.
        while (abs >= Math.pow(2, e + 1)) e++;
        while (abs < Math.pow(2, e)) e--;
        exp = e + bias;
        var mantissa = abs / Math.pow(2, e) - 1;
        frac = BigInt(roundTiesEven(mantissa * Math.pow(2, fracBits)));
        if (frac >= (1n << BigInt(fracBits))) { frac = 0n; exp++; }
        if (exp >= (1 << expBits) - 1) {
          exp = (1 << expBits) - 1;
          frac = 0n;
        }
      }
    }
    var bits = (sign << BigInt(size * 8 - 1)) |
      (BigInt(exp) << BigInt(fracBits)) | frac;
    for (var i = 0; i < size; i++) {
      var byte = Number((bits >> BigInt(i * 8)) & 255n);
      bytes[off + (littleEndian ? i : size - 1 - i)] = byte;
    }
  }

  var typedArrayBaseProto = {};
  function makeTypedArrayCtor(name) {
    var kind = TYPED_KINDS[name];
    function Ctor(arg, byteOffset, length) {
      requireNew(this, Ctor, name);
      var buffer, off = 0, count, tracking = false;
      if (isArrayBuffer(arg)) {
        buffer = arg;
        off = toIntegerOrInfinity(
          byteOffset === undefined ? 0 : byteOffset);
        if (off < 0)
          throw new RangeError("Start offset " + off +
            " is outside the bounds of the buffer");
        if (off % kind.size !== 0)
          throw new RangeError("start offset of " + name +
            " should be a multiple of " + kind.size);
        if (length !== undefined) {
          count = toIntegerOrInfinity(length);
          if (count < 0)
            throw new RangeError(
              "Invalid typed array length: " + count);
        }
        var bb = bufferBrand.get(buffer);
        if (bb.detached)
          throw new TypeError("Cannot perform Construct " +
            "on a detached ArrayBuffer");
        var blen = bb.len;
        if (length === undefined) {
          if (off > blen)
            throw new RangeError("Start offset " + off +
              " is outside the bounds of the buffer");
          tracking = bb.max !== null;
          if (!tracking && (blen - off) % kind.size !== 0)
            throw new RangeError("byte length of " + name +
              " should be a multiple of " + kind.size);
          count = Math.floor((blen - off) / kind.size);
        } else if (off + count * kind.size > blen) {
          throw new RangeError(
            "Invalid typed array length: " + count);
        }
      } else if (isTypedArray(arg) || Array.isArray(arg) ||
                 (arg !== null && typeof arg === "object" &&
                  (typeof arg.length === "number" ||
                   typeof arg[Symbol.iterator] === "function"))) {
        var items;
        if (isTypedArray(arg)) {
          if (viewOOB(viewBrand.get(arg)))
            throw new TypeError("Cannot perform Construct " +
              "on a detached ArrayBuffer");
          items = [];
          for (var i = 0; i < arg.length; i++) items.push(arg[i]);
        } else if (typeof arg[Symbol.iterator] === "function" &&
                   !Array.isArray(arg)) {
          items = Array.from(arg);
        } else {
          items = [];
          var n = toIntegerOrInfinity(arg.length);
          for (var j = 0; j < n; j++) items.push(arg[j]);
        }
        count = items.length;
        buffer = new ArrayBuffer(count * kind.size);
        var internal0 = { kind: name, size: kind.size, buffer: buffer,
                          byteOffset: 0, length: count, ctor: Ctor };
        for (var k = 0; k < count; k++) writeElement(internal0, k, items[k]);
        return wrapView(this, internal0);
      } else {
        count = arg === undefined ? 0 : toIntegerOrInfinity(arg);
        if (count < 0 || count > 2147483647)
          throw new RangeError(
            "Invalid typed array length: " + count);
        buffer = new ArrayBuffer(count * kind.size);
      }
      return wrapView(this, { kind: name, size: kind.size, buffer: buffer,
                              byteOffset: off, length: count, ctor: Ctor,
                              tracking: tracking });
    }
    var proto = Object.create(typedArrayBaseProto);
    iface(name, Ctor, proto);
    // Node: no own Symbol.toStringTag on each TypedArray
    // prototype; the %TypedArray%.prototype accessor answers
    // the kind name for instances, undefined otherwise.
    delete proto[Symbol.toStringTag];
    Object.setPrototypeOf(Ctor, TypedArrayBase);
    // Test262 TypedArray BYTES_PER_ELEMENT/prototype: locked,
    // non-enumerable on both ctor and prototype. from/of live
    // on the shared %TypedArray% base (below), not own here.
    Object.defineProperty(Ctor, "prototype",
      { value: proto, writable: false, enumerable: false,
        configurable: false });
    Object.defineProperty(Ctor, "BYTES_PER_ELEMENT",
      { value: kind.size, writable: false, enumerable: false,
        configurable: false });
    Object.defineProperty(proto, "BYTES_PER_ELEMENT",
      { value: kind.size, writable: false, enumerable: false,
        configurable: false });
    return Ctor;
  }
  function TypedArrayBase() {
    throw new TypeError("Abstract class TypedArray not directly constructable");
  }
  Object.defineProperty(TypedArrayBase, "prototype",
    { value: typedArrayBaseProto, writable: false,
      enumerable: false, configurable: false });
  Object.defineProperty(typedArrayBaseProto, "constructor",
    { value: TypedArrayBase, writable: true,
      enumerable: false, configurable: true });
  try {
    Object.defineProperty(TypedArrayBase, "name",
      { value: "TypedArray", configurable: true });
  } catch (e) {}
  // TypedArraySpeciesCreate: this.constructor[Symbol.species]
  // decides the result constructor for subarray/slice/map/
  // filter; null/undefined species falls back to the kind's
  // own constructor. toSorted/toReversed/with deliberately
  // do NOT use species (plain kind copy, as in Node).
  function taSpeciesCtor(self, internal) {
    var ctor = self.constructor;
    if (ctor !== undefined && ctor !== null) {
      var species = ctor[Symbol.species];
      if (species !== undefined && species !== null)
        return species;
    }
    return internal.ctor;
  }
  function taPlainCopy(self, internal) {
    var len = viewLength(internal);
    var out = new internal.ctor(len);
    for (var i = 0; i < len; i++) out[i] = self[i];
    return out;
  }
  defMethod(TypedArrayBase, "from", function from(source) {
    var Ctor = this;
    var mapFn = arguments[1], thisArg = arguments[2];
    if (mapFn !== undefined && typeof mapFn !== "function")
      throw new TypeError(
        (source === null ? "" : "") +
        (typeof mapFn) + " " + String(mapFn) +
        " is not a function");
    if (isTypedArray(source) && viewOOB(viewBrand.get(source)))
      throw new TypeError("Cannot perform %TypedArray%." +
        "prototype.values on a detached ArrayBuffer");
    if (source === null || source === undefined)
      throw new TypeError((source === null ? "object null" :
        "undefined") + " is not iterable (cannot read " +
        "property Symbol(Symbol.iterator))");
    var items;
    if (source !== null && source !== undefined &&
        typeof source[Symbol.iterator] === "function" &&
        !isTypedArray(source)) {
      items = Array.from(source);
    } else if (source !== null && source !== undefined &&
               (isTypedArray(source) || Array.isArray(source) ||
                typeof source.length === "number")) {
      // array-like: read by index so holes/missing entries
      // become undefined (slice.call kept holes, which the
      // mapFn then skipped and the ctor read as 0)
      items = [];
      var n = toIntegerOrInfinity(source.length);
      if (n < 0) n = 0;
      for (var i = 0; i < n; i++) items.push(source[i]);
    } else {
      items = Array.from(source);
    }
    if (mapFn !== undefined) {
      items = items.map(function (v, i) {
        return mapFn.call(thisArg, v, i);
      });
    }
    return new Ctor(items);
  });
  defMethod(TypedArrayBase, "of", function of() {
    return new this([].slice.call(arguments));
  });
  defSpecies(TypedArrayBase);
  var taTagGet = function () {
    var internal = viewBrand.get(this);
    return internal ? internal.kind : undefined;
  };
  try {
    Object.defineProperty(taTagGet, "name",
      { value: "get [Symbol.toStringTag]", configurable: true });
  } catch (e) {}
  Object.defineProperty(typedArrayBaseProto, Symbol.toStringTag, {
    configurable: true,
    get: taTagGet
  });
  function viewLength(internal) {
    return Math.floor(viewByteLen(internal) / internal.size);
  }
  function wrapView(target, internal) {
    internal.byteLength = internal.length * internal.size;
    viewBrand.set(target, internal);
    var proxy = new Proxy(target, {
      get: function (t, prop, receiver) {
        if (typeof prop === "string" && isIndexProp(prop)) {
          var idx = Number(prop);
          if (idx < viewLength(internal)) return readElement(internal, idx);
          return undefined;
        }
        return Reflect.get(t, prop, receiver);
      },
      set: function (t, prop, value, receiver) {
        if (typeof prop === "string" && isIndexProp(prop)) {
          var idx = Number(prop);
          if (idx < viewLength(internal)) writeElement(internal, idx, value);
          return true;
        }
        return Reflect.set(t, prop, value, receiver);
      },
      has: function (t, prop) {
        if (typeof prop === "string" && isIndexProp(prop))
          return Number(prop) < viewLength(internal);
        return Reflect.has(t, prop);
      },
      ownKeys: function (t) {
        var keys = [];
        for (var i = 0; i < viewLength(internal); i++) keys.push(String(i));
        return keys.concat(Reflect.ownKeys(t));
      },
      getOwnPropertyDescriptor: function (t, prop) {
        if (typeof prop === "string" && isIndexProp(prop) &&
            Number(prop) < viewLength(internal)) {
          return { value: readElement(internal, Number(prop)),
                   writable: true, enumerable: true, configurable: true };
        }
        return Reflect.getOwnPropertyDescriptor(t, prop);
      },
      defineProperty: function (t, prop, desc) {
        if (typeof prop === "string" && isIndexProp(prop)) {
          var idx = Number(prop);
          if (idx < viewLength(internal)) {
            if ("get" in desc || "set" in desc ||
                ("configurable" in desc && !desc.configurable) ||
                ("enumerable" in desc && !desc.enumerable) ||
                ("writable" in desc && !desc.writable))
              throw new TypeError("Cannot redefine property: " + prop);
            if ("value" in desc)
              writeElement(internal, idx, desc.value);
            return true;
          }
          throw new TypeError("Invalid typed array index");
        }
        return Reflect.defineProperty(t, prop, desc);
      },
      deleteProperty: function (t, prop) {
        if (typeof prop === "string" && isIndexProp(prop) &&
            Number(prop) < viewLength(internal)) return false;
        return Reflect.deleteProperty(t, prop);
      }
    });
    viewBrand.set(proxy, internal);
    return proxy;
  }
  function isIndexProp(prop) {
    if (prop === "") return false;
    var n = Number(prop);
    return Number.isInteger(n) && n >= 0 && String(n) === prop;
  }
  function viewInternal(self, what) {
    var internal = viewBrand.get(self);
    if (!internal || internal.kind === "DataView")
      throw new TypeError(what + ": illegal invocation");
    return internal;
  }
  // %TypedArray%.prototype shared surface
  defGetter(typedArrayBaseProto, "length", function () {
    return viewLength(viewInternal(this, "TypedArray.prototype.length"));
  });
  defGetter(typedArrayBaseProto, "byteLength", function () {
    var internal = viewInternal(this, "TypedArray.prototype.byteLength");
    return viewByteLen(internal);
  });
  defGetter(typedArrayBaseProto, "byteOffset", function () {
    var internal = viewInternal(this, "TypedArray.prototype.byteOffset");
    return viewOOB(internal) ? 0 : internal.byteOffset;
  });
  defGetter(typedArrayBaseProto, "buffer", function () {
    return viewInternal(this, "TypedArray.prototype.buffer").buffer;
  });
  defMethod(typedArrayBaseProto, "set", function (source) {
    var offset = arguments[1];
    var internal = viewInternal(this, "TypedArray.prototype.set");
    offset = toIntegerOrInfinity(
      offset === undefined ? 0 : offset);
    if (offset < 0) throw new RangeError("offset is out of bounds");
    validateView(internal, "set");
    if (isTypedArray(source))
      validateView(viewBrand.get(source), "set");
    // Bulk path: Uint8Array.set(Uint8Array) is a byte copy
    // (wasm Memory.grow copies the whole memory this way;
    // per-element JS over tens of MiB is minutes).
    if (internal.kind === "Uint8Array" && isTypedArray(source)) {
      var srcInternal = viewBrand.get(source);
      if (srcInternal.kind === "Uint8Array") {
        if (offset + source.length > viewLength(internal))
          throw new RangeError("offset is out of bounds");
        bufCopy(bufferBrand.get(internal.buffer),
                internal.byteOffset + offset,
                bufferBrand.get(srcInternal.buffer),
                srcInternal.byteOffset, source.length);
        return;
      }
    }
    if (internal.kind === "Uint8Array" &&
        Array.isArray(source)) {
      if (offset + source.length > viewLength(internal))
        throw new RangeError("offset is out of bounds");
      bufWriteArray(bufferBrand.get(internal.buffer),
                    internal.byteOffset + offset,
                    source, 0, source.length);
      return;
    }
    var items;
    if (isTypedArray(source)) {
      items = [];
      for (var i = 0; i < source.length; i++) items.push(source[i]);
    } else {
      // Read length once: a length getter may detach the
      // target (Node then completes a zero-length set).
      var srcLenRaw = source === null || source === undefined
        ? undefined : source.length;
      if (typeof srcLenRaw !== "number")
        throw new TypeError("set: source is not array-like");
      var srcLen = toIntegerOrInfinity(srcLenRaw);
      items = [];
      for (var si = 0; si < srcLen; si++) items.push(source[si]);
    }
    if (offset + items.length > viewLength(internal))
      throw new RangeError("offset is out of bounds");
    for (var j = 0; j < items.length; j++)
      writeElement(internal, offset + j, items[j]);
  });
  defMethod(typedArrayBaseProto, "subarray", function (begin, end) {
    // No ValidateTypedArray: begin/end getters run even on
    // a detached view, then construction throws Construct.
    var internal = viewInternal(this, "TypedArray.prototype.subarray");
    var len = viewLength(internal);
    var from = clampIndex(toIntegerOrInfinity(
      begin === undefined ? 0 : begin), len);
    var to = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    var Species = taSpeciesCtor(this, internal);
    if (internal.tracking && end === undefined)
      return new Species(internal.buffer,
        internal.byteOffset + from * internal.size);
    return new Species(internal.buffer,
      internal.byteOffset + from * internal.size,
      Math.max(to - from, 0));
  });
  defMethod(typedArrayBaseProto, "slice", function (begin, end) {
    var internal = viewInternal(this, "TypedArray.prototype.slice");
    var len = validateView(internal, "slice");
    var from = clampIndex(toIntegerOrInfinity(
      begin === undefined ? 0 : begin), len);
    var to = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    validateView(internal, "slice");
    var Species = taSpeciesCtor(this, internal);
    var out = new Species(Math.max(to - from, 0));
    if (internal.kind === "Uint8Array" &&
        Species === internal.ctor) {
      var outInternal = viewBrand.get(out);
      bufCopy(bufferBrand.get(outInternal.buffer),
              outInternal.byteOffset,
              bufferBrand.get(internal.buffer),
              internal.byteOffset + from, Math.max(to - from, 0));
      return out;
    }
    for (var i = from; i < to; i++) out[i - from] = this[i];
    return out;
  });
  defMethod(typedArrayBaseProto, "fill", function (value, start, end) {
    var internal = viewInternal(this, "TypedArray.prototype.fill");
    var len = validateView(internal, "fill");
    var from = clampIndex(toIntegerOrInfinity(
      start === undefined ? 0 : start), len);
    var to = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    len = validateView(internal, "fill");
    from = Math.min(from, len);
    to = Math.min(to, len);
    if (internal.kind === "Uint8Array" && to > from) {
      var b = bufferBrand.get(internal.buffer);
      if (b.bytes) {
        for (var k = from; k < to; k++)
          b.bytes[internal.byteOffset + k] = Number(value) & 255;
      } else {
        bufEnsure(b);
        tokBytes(6, b.nb, internal.byteOffset + from,
                 to - from, Number(value) & 255);
      }
      return this;
    }
    for (var i = from; i < to; i++) writeElement(internal, i, value);
    return this;
  });
  defMethod(typedArrayBaseProto, "copyWithin", function (target, start, end) {
    var internal = viewInternal(this, "TypedArray.prototype.copyWithin");
    var len = validateView(internal, "copyWithin");
    var to = clampIndex(toIntegerOrInfinity(
      target === undefined ? 0 : target), len);
    var from = clampIndex(toIntegerOrInfinity(
      start === undefined ? 0 : start), len);
    var fin = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    validateView(internal, "copyWithin");
    var count = Math.min(fin - from, len - to);
    var snapshot = [];
    for (var i = 0; i < count; i++) snapshot.push(this[from + i]);
    for (var j = 0; j < count; j++) writeElement(internal, to + j, snapshot[j]);
    return this;
  });
  defMethod(typedArrayBaseProto, "reverse", function () {
    var internal = viewInternal(this, "TypedArray.prototype.reverse");
    var len = validateView(internal, "reverse");
    for (var i = 0; i < Math.floor(len / 2); i++) {
      var tmp = this[i];
      this[i] = this[len - 1 - i];
      this[len - 1 - i] = tmp;
    }
    return this;
  });
  defMethod(typedArrayBaseProto, "toReversed", function () {
    var internal = viewInternal(this,
      "TypedArray.prototype.toReversed");
    validateView(internal, "toReversed");
    return taPlainCopy(this, internal).reverse();
  });
  defMethod(typedArrayBaseProto, "sort", function (compareFn) {
    var internal = viewInternal(this, "TypedArray.prototype.sort");
    if (compareFn !== undefined && typeof compareFn !== "function")
      throw new TypeError("The comparison function must be " +
        "either a function or undefined: " + String(compareFn));
    var len = validateView(internal, "sort");
    var items = [];
    for (var i = 0; i < len; i++) items.push(this[i]);
    items.sort(compareFn || function (a, b) {
      // Default TypedArray sort is a total numeric order
      // (CompareTypedArrayElements): NaN sorts last, -0
      // before +0. A plain a<b comparator leaves NaN
      // wherever it started and the array unsorted.
      if (a !== a) return b !== b ? 0 : 1;
      if (b !== b) return -1;
      if (a < b) return -1;
      if (a > b) return 1;
      if (a === 0 && b === 0) {
        var ai = 1 / a, bi = 1 / b;
        if (ai !== bi) return ai < bi ? -1 : 1;
      }
      return 0;
    });
    for (var j = 0; j < items.length; j++) writeElement(internal, j, items[j]);
    return this;
  });
  defMethod(typedArrayBaseProto, "toSorted", function (compareFn) {
    var internal = viewInternal(this,
      "TypedArray.prototype.toSorted");
    if (compareFn !== undefined && typeof compareFn !== "function")
      throw new TypeError("The comparison function must be " +
        "either a function or undefined: " + String(compareFn));
    validateView(internal, "toSorted");
    return taPlainCopy(this, internal).sort(compareFn);
  });
  defMethod(typedArrayBaseProto, "join", function (sep) {
    validateView(viewInternal(this,
      "TypedArray.prototype.join"), "join");
    return Array.prototype.join.call(this, sep);
  });
  defMethod(typedArrayBaseProto, "indexOf", function (search, from) {
    var internal = viewInternal(this, "TypedArray.prototype.indexOf");
    var len = validateView(internal, "indexOf");
    var i = from === undefined ? 0 : toIntegerOrInfinity(from);
    if (i < 0) i = Math.max(len + i, 0);
    for (; i < len; i++) if (this[i] === search) return i;
    return -1;
  });
  defMethod(typedArrayBaseProto, "lastIndexOf", function (search, from) {
    var internal = viewInternal(this, "TypedArray.prototype.lastIndexOf");
    var len = validateView(internal, "lastIndexOf");
    var i = from === undefined ? len - 1 : toIntegerOrInfinity(from);
    if (i < 0) i = len + i;
    if (i >= len) i = len - 1;
    for (; i >= 0; i--) if (this[i] === search) return i;
    return -1;
  });
  defMethod(typedArrayBaseProto, "includes", function (search, from) {
    var internal = viewInternal(this, "TypedArray.prototype.includes");
    var len = validateView(internal, "includes");
    var i = from === undefined ? 0 : toIntegerOrInfinity(from);
    if (i < 0) i = Math.max(len + i, 0);
    for (; i < len; i++) {
      var v = this[i];
      if (v === search || (Number.isNaN(v) && Number.isNaN(search)))
        return true;
    }
    return false;
  });
  defMethod(typedArrayBaseProto, "at", function (index) {
    var internal = viewInternal(this, "TypedArray.prototype.at");
    var len = validateView(internal, "at");
    var i = toIntegerOrInfinity(index);
    if (i < 0) i += len;
    return i >= 0 && i < len ? this[i] : undefined;
  });
  defMethod(typedArrayBaseProto, "with", function (index, value) {
    var internal = viewInternal(this, "TypedArray.prototype.with");
    var len = validateView(internal, "with");
    var i = toIntegerOrInfinity(index);
    if (i < 0) i += len;
    if (i < 0 || i >= len) throw new RangeError("Invalid index");
    var out = taPlainCopy(this, internal);
    out[i] = value;
    return out;
  });
  ["forEach", "map", "filter", "every", "some", "find", "findIndex",
   "findLast", "findLastIndex", "reduce", "reduceRight"]
    .forEach(function (name) {
      defMethod(typedArrayBaseProto, name, function (callback, thisArg) {
        var internal = viewInternal(this, "TypedArray.prototype." + name);
        var len = validateView(internal,
          name === "findLastIndex" ? "findIndexLast" : name);
        if (typeof callback !== "function")
          throw new TypeError(name + ": callback is not a function");
        var i, v;
        if (name === "forEach") {
          for (i = 0; i < len; i++) callback.call(thisArg, this[i], i, this);
          return undefined;
        }
        if (name === "map") {
          var mapped = new (taSpeciesCtor(this, internal))(len);
          for (i = 0; i < len; i++)
            mapped[i] = callback.call(thisArg, this[i], i, this);
          return mapped;
        }
        if (name === "filter") {
          var kept = [];
          for (i = 0; i < len; i++) {
            v = this[i];
            if (callback.call(thisArg, v, i, this)) kept.push(v);
          }
          return new (taSpeciesCtor(this, internal))(kept);
        }
        if (name === "every" || name === "some") {
          for (i = 0; i < len; i++) {
            v = !!callback.call(thisArg, this[i], i, this);
            if (name === "every" && !v) return false;
            if (name === "some" && v) return true;
          }
          return name === "every";
        }
        if (name.indexOf("find") === 0) {
          var reverse = name.indexOf("Last") >= 0;
          for (var k = 0; k < len; k++) {
            i = reverse ? len - 1 - k : k;
            v = this[i];
            if (callback.call(thisArg, v, i, this))
              return name.endsWith("Index") ? i : v;
          }
          return name.endsWith("Index") ? -1 : undefined;
        }
        // reduce / reduceRight (thisArg is the initial value)
        var reverseR = name === "reduceRight";
        var acc, started = arguments.length > 1;
        acc = thisArg;
        for (var r = 0; r < len; r++) {
          i = reverseR ? len - 1 - r : r;
          if (!started) { acc = this[i]; started = true; continue; }
          acc = callback(acc, this[i], i, this);
        }
        if (!started)
          throw new TypeError("Reduce of empty array with no initial value");
        return acc;
      });
    });
  function taIterator(internal, self, kind) {
    var i = 0;
    return iteratorOf(function () {
      if (viewOOB(internal))
        throw new TypeError("Cannot perform Array " +
          "Iterator.prototype.next on a detached ArrayBuffer");
      if (i >= viewLength(internal))
        return { value: undefined, done: true };
      var idx = i++;
      if (kind === "keys")
        return { value: idx, done: false };
      if (kind === "entries")
        return { value: [idx, self[idx]], done: false };
      return { value: self[idx], done: false };
    });
  }
  defMethod(typedArrayBaseProto, "keys", function () {
    var internal = viewInternal(this, "TypedArray.prototype.keys");
    validateView(internal, "keys");
    return taIterator(internal, this, "keys");
  });
  defMethod(typedArrayBaseProto, "values", function () {
    var internal = viewInternal(this, "TypedArray.prototype.values");
    validateView(internal, "values");
    return taIterator(internal, this, "values");
  });
  defMethod(typedArrayBaseProto, "entries", function () {
    var internal = viewInternal(this, "TypedArray.prototype.entries");
    validateView(internal, "entries");
    return taIterator(internal, this, "entries");
  });
  Object.defineProperty(typedArrayBaseProto, Symbol.iterator, {
    value: typedArrayBaseProto.values, writable: true, configurable: true
  });
  // %TypedArray%.prototype.toString IS Array.prototype.toString
  // (identity holds in Node); it delegates to this.join, and
  // the TypedArray join validates detached/out-of-bounds.
  Object.defineProperty(typedArrayBaseProto, "toString", {
    value: Array.prototype.toString,
    writable: true, enumerable: false, configurable: true
  });
  defMethod(typedArrayBaseProto, "toLocaleString", function () {
    validateView(viewInternal(this,
      "TypedArray.prototype.toLocaleString"), "toLocaleString");
    return Array.prototype.toLocaleString.call(this);
  });
  function iteratorOf(next) {
    var it = { next: next };
    it[Symbol.iterator] = function () { return this; };
    return it;
  }

  var typedArrayCtors = {};
  Object.keys(TYPED_KINDS).forEach(function (name) {
    typedArrayCtors[name] = makeTypedArrayCtor(name);
  });
  var Uint8ArrayCtor = typedArrayCtors.Uint8Array;
  // Uint8Array base64/hex (TC39 stage 4; Node 24 lacks the
  // whole family, so test 106 asserts internally and prints
  // one line either way). Named function expressions give
  // the spec name; the short parameter lists give the spec
  // length (toBase64/toHex 0, the rest 1), options ride in
  // arguments[1] / arguments[0].
  function u8Internal(self, what) {
    var internal = viewBrand.get(self);
    if (!internal || internal.kind !== "Uint8Array")
      throw new TypeError(what + ": illegal invocation");
    return internal;
  }
  // Detached or shrunk-resizable (fixed-length view now out
  // of bounds) is a TypeError, checked after option getters
  // have run, per spec order.
  function u8CheckBounds(internal, what) {
    var b = bufferBrand.get(internal.buffer);
    if (viewOOB(internal))
      throw new TypeError(what +
        ": Uint8Array is detached or out of bounds");
    return b;
  }
  function u8Options(options) {
    if (options === undefined) return {};
    if (options !== null &&
        (typeof options === "object" ||
         typeof options === "function"))
      return options;
    throw new TypeError("options is not an object");
  }
  function u8Alphabet(opts) {
    var alphabet = opts.alphabet;
    if (alphabet === undefined) return "base64";
    if (alphabet !== "base64" && alphabet !== "base64url")
      throw new TypeError("invalid alphabet");
    return alphabet;
  }
  function u8LastChunk(opts) {
    var handling = opts.lastChunkHandling;
    if (handling === undefined) return "loose";
    if (handling !== "loose" && handling !== "strict" &&
        handling !== "stop-before-partial")
      throw new TypeError("invalid lastChunkHandling");
    return handling;
  }
  function u8String(string, what) {
    if (typeof string !== "string")
      throw new TypeError(what + ": argument is not a string");
    return string;
  }
  // DecodeBase64Chunk over 2-4 alphabet values. Returns the
  // byte list, or null when strict extra bits are nonzero.
  function b64Chunk(vals, throwOnExtraBits) {
    var v0 = vals[0], v1 = vals[1];
    var v2 = vals.length > 2 ? vals[2] : 0;
    var v3 = vals.length > 3 ? vals[3] : 0;
    if (vals.length === 2) {
      if (throwOnExtraBits && (v1 & 15) !== 0) return null;
      return [(v0 << 2) | (v1 >> 4)];
    }
    if (vals.length === 3) {
      if (throwOnExtraBits && (v2 & 3) !== 0) return null;
      return [(v0 << 2) | (v1 >> 4),
              ((v1 & 15) << 4) | (v2 >> 2)];
    }
    return [(v0 << 2) | (v1 >> 4),
            ((v1 & 15) << 4) | (v2 >> 2),
            ((v2 & 3) << 6) | v3];
  }
  // FromBase64: {read, bytes, error}. ASCII whitespace is
  // skipped; padding must complete the final chunk; decoding
  // stops at a chunk boundary once maxLength bytes are in
  // (setFromBase64 capacity), leaving read at the last full
  // chunk. Bytes decoded before an error are still returned
  // so setFromBase64 writes them before throwing.
  function fromBase64Impl(string, alphabet, handling,
                          maxLength) {
    var slen = string.length;
    var bytes = [], read = 0, index = 0, chunk = [];
    function fail() {
      return { read: read, bytes: bytes,
               error: new SyntaxError(
                 "invalid base64 string") };
    }
    function skipWs(i) {
      while (i < slen) {
        var c = string.charCodeAt(i);
        if (c !== 9 && c !== 10 && c !== 12 && c !== 13 &&
            c !== 32)
          break;
        i++;
      }
      return i;
    }
    if (maxLength === 0)
      return { read: 0, bytes: bytes, error: null };
    while (true) {
      index = skipWs(index);
      if (index === slen) {
        if (chunk.length > 0) {
          if (handling === "stop-before-partial")
            return { read: read, bytes: bytes, error: null };
          if (handling === "strict" || chunk.length === 1)
            return fail();
          var tail = b64Chunk(chunk, false);
          for (var t = 0; t < tail.length; t++)
            bytes.push(tail[t]);
        }
        return { read: slen, bytes: bytes, error: null };
      }
      var code = string.charCodeAt(index);
      index++;
      if (code === 61) { // "="
        if (chunk.length < 2) return fail();
        index = skipWs(index);
        if (chunk.length === 2) {
          if (index === slen) {
            if (handling === "stop-before-partial")
              return { read: read, bytes: bytes,
                       error: null };
            return fail();
          }
          if (string.charCodeAt(index) === 61)
            index = skipWs(index + 1);
        }
        if (index < slen) return fail();
        var decoded = b64Chunk(chunk,
                               handling === "strict");
        if (decoded === null) return fail();
        for (var d = 0; d < decoded.length; d++)
          bytes.push(decoded[d]);
        return { read: slen, bytes: bytes, error: null };
      }
      var val;
      if (code >= 65 && code <= 90) val = code - 65;
      else if (code >= 97 && code <= 122) val = code - 71;
      else if (code >= 48 && code <= 57) val = code + 4;
      else if (alphabet === "base64" && code === 43) val = 62;
      else if (alphabet === "base64" && code === 47) val = 63;
      else if (alphabet === "base64url" && code === 45)
        val = 62;
      else if (alphabet === "base64url" && code === 95)
        val = 63;
      else return fail();
      var remaining = maxLength - bytes.length;
      if ((remaining === 1 && chunk.length === 2) ||
          (remaining === 2 && chunk.length === 3))
        return { read: read, bytes: bytes, error: null };
      chunk.push(val);
      if (chunk.length === 4) {
        var full = b64Chunk(chunk, false);
        bytes.push(full[0], full[1], full[2]);
        chunk = [];
        read = index;
        if (bytes.length === maxLength)
          return { read: read, bytes: bytes, error: null };
      }
    }
  }
  // FromHex: {read, bytes, error}. Odd length fails before
  // any byte; pairs past maxLength are not even validated.
  function hexVal(code) {
    if (code >= 48 && code <= 57) return code - 48;
    if (code >= 97 && code <= 102) return code - 87;
    if (code >= 65 && code <= 70) return code - 55;
    return -1;
  }
  function fromHexImpl(string, maxLength) {
    var length = string.length, bytes = [], read = 0;
    if (length % 2 !== 0)
      return { read: 0, bytes: bytes,
               error: new SyntaxError("invalid hex string") };
    while (read < length && bytes.length < maxLength) {
      var hi = hexVal(string.charCodeAt(read));
      var lo = hexVal(string.charCodeAt(read + 1));
      if (hi < 0 || lo < 0)
        return { read: read, bytes: bytes,
                 error: new SyntaxError(
                   "invalid hex string") };
      read += 2;
      bytes.push(hi * 16 + lo);
    }
    return { read: read, bytes: bytes, error: null };
  }
  defMethod(Uint8ArrayCtor.prototype, "toBase64",
    function toBase64() {
      var internal = u8Internal(this,
        "Uint8Array.prototype.toBase64");
      var opts = u8Options(arguments[0]);
      var alphabet = u8Alphabet(opts);
      var omitPadding = !!opts.omitPadding;
      var b = u8CheckBounds(internal,
        "Uint8Array.prototype.toBase64");
      var b64 = bytesToB64(bufSliceArray(b,
        internal.byteOffset,
        internal.byteOffset + viewLength(internal)));
      if (alphabet === "base64url")
        b64 = b64.replace(/\+/g, "-").replace(/\//g, "_");
      if (omitPadding) b64 = b64.replace(/=+$/, "");
      return b64;
    });
  defMethod(Uint8ArrayCtor.prototype, "toHex",
    function toHex() {
      var internal = u8Internal(this,
        "Uint8Array.prototype.toHex");
      var b = u8CheckBounds(internal,
        "Uint8Array.prototype.toHex");
      return bufSliceArray(b, internal.byteOffset,
        internal.byteOffset + viewLength(internal))
        .map(function (byte) {
          return byte.toString(16).padStart(2, "0");
        }).join("");
    });
  defMethod(Uint8ArrayCtor, "fromBase64",
    function fromBase64(string) {
      u8String(string, "Uint8Array.fromBase64");
      var opts = u8Options(arguments[1]);
      var result = fromBase64Impl(string, u8Alphabet(opts),
        u8LastChunk(opts), Infinity);
      if (result.error) throw result.error;
      return new Uint8ArrayCtor(result.bytes);
    });
  defMethod(Uint8ArrayCtor.prototype, "setFromBase64",
    function setFromBase64(string) {
      var internal = u8Internal(this,
        "Uint8Array.prototype.setFromBase64");
      u8String(string, "Uint8Array.prototype.setFromBase64");
      var opts = u8Options(arguments[1]);
      var alphabet = u8Alphabet(opts);
      var handling = u8LastChunk(opts);
      var b = u8CheckBounds(internal,
        "Uint8Array.prototype.setFromBase64");
      var result = fromBase64Impl(string, alphabet, handling,
                                  viewLength(internal));
      bufWriteArray(b, internal.byteOffset, result.bytes, 0,
                    result.bytes.length);
      if (result.error) throw result.error;
      return { read: result.read,
               written: result.bytes.length };
    });
  defMethod(Uint8ArrayCtor, "fromHex",
    function fromHex(string) {
      u8String(string, "Uint8Array.fromHex");
      var result = fromHexImpl(string, Infinity);
      if (result.error) throw result.error;
      return new Uint8ArrayCtor(result.bytes);
    });
  defMethod(Uint8ArrayCtor.prototype, "setFromHex",
    function setFromHex(string) {
      var internal = u8Internal(this,
        "Uint8Array.prototype.setFromHex");
      u8String(string, "Uint8Array.prototype.setFromHex");
      var b = u8CheckBounds(internal,
        "Uint8Array.prototype.setFromHex");
      var result = fromHexImpl(string, viewLength(internal));
      bufWriteArray(b, internal.byteOffset, result.bytes, 0,
                    result.bytes.length);
      if (result.error) throw result.error;
      return { read: result.read,
               written: result.bytes.length };
    });

  // ---- DataView ----
  var dataViewBrand = new WeakMap();
  function DataView(buffer, byteOffset, byteLength) {
    requireNew(this, DataView, "DataView");
    if (!isArrayBuffer(buffer))
      throw new TypeError("DataView: first argument is not an ArrayBuffer");
    var bb = bufferBrand.get(buffer);
    var off = toIntegerOrInfinity(
      byteOffset === undefined ? 0 : byteOffset);
    if (off < 0)
      throw new RangeError("Start offset " + off +
        " is outside the bounds of the buffer");
    if (bb.detached)
      throw new TypeError("Cannot perform DataView " +
        "constructor on a detached ArrayBuffer");
    var blen = bb.len;
    if (off > blen)
      throw new RangeError("Start offset " + off +
        " is outside the bounds of the buffer");
    var tracking = false, len;
    if (byteLength === undefined) {
      if (off > blen)
        throw new RangeError("Start offset " + off +
          " is outside the bounds of the buffer");
      tracking = bb.max !== null;
      len = blen - off;
    } else {
      len = toIntegerOrInfinity(byteLength);
      if (len < 0 || off + len > blen)
        throw new RangeError("Invalid DataView length " + len);
    }
    var internal = { kind: "DataView", size: 1, buffer: buffer,
                     byteOffset: off, length: len, byteLength: len,
                     tracking: tracking };
    dataViewBrand.set(this, internal);
    viewBrand.set(this, internal);
  }
  var dataViewProto = {};
  defGetter(dataViewProto, "buffer", function () {
    return brand(dataViewBrand, this, "DataView.prototype.buffer").buffer;
  });
  defGetter(dataViewProto, "byteLength", function () {
    var b = brand(dataViewBrand, this, "DataView.prototype.byteLength");
    if (viewOOB(b))
      throw new TypeError("Cannot perform get DataView." +
        "prototype.byteLength on a detached ArrayBuffer");
    return viewByteLen(b);
  });
  defGetter(dataViewProto, "byteOffset", function () {
    var b = brand(dataViewBrand, this, "DataView.prototype.byteOffset");
    if (viewOOB(b))
      throw new TypeError("Cannot perform get DataView." +
        "prototype.byteOffset on a detached ArrayBuffer");
    return b.byteOffset;
  });
  // Offset conversion runs first (getter called even when
  // detached); set-value conversion runs before the bounds
  // check, so a value getter that detaches also throws the
  // detached wording.
  function dvOffset(self, offset, what) {
    var b = brand(dataViewBrand, self, what);
    return { internal: b,
             offset: toIntegerOrInfinity(offset) };
  }
  function dvBounds(c, size, method) {
    if (viewOOB(c.internal))
      throw new TypeError("Cannot perform DataView." +
        "prototype." + method + " on a detached ArrayBuffer");
    if (c.offset < 0 || c.offset + size > viewByteLen(c.internal))
      throw new RangeError(
        "Offset is outside the bounds of the DataView");
    c.at = c.internal.byteOffset + c.offset;
    return c;
  }
  function dvInt(size, signed, bigint) {
    return {
      get: function (offset) { var littleEndian = arguments[1];
        var c = dvBounds(dvOffset(this, offset, "DataView get"),
                         size, arguments[2]);
        var b = bufferBrand.get(c.internal.buffer);
        if (bigint) {
          var v = 0n;
          for (var i = 0; i < 8; i++) {
            var byte = bufGet(b, c.at + (littleEndian ? 7 - i : i));
            v = (v << 8n) | BigInt(byte);
          }
          return signed ? BigInt.asIntN(64, v) : v;
        }
        var uv = 0;
        for (var j = 0; j < size; j++) {
          var bj = bufGet(b, c.at + (littleEndian ? size - 1 - j : j));
          uv = uv * 256 + bj;
        }
        if (signed && uv >= Math.pow(2, size * 8 - 1))
          uv -= Math.pow(2, size * 8);
        return uv;
      },
      set: function (offset, value) { var littleEndian = arguments[2];
        var c0 = dvOffset(this, offset, "DataView set");
        var converted = bigint ? BigInt(value) : Number(value);
        var c = dvBounds(c0, size, arguments[3]);
        var b = bufferBrand.get(c.internal.buffer);
        if (bigint) {
          var bv = BigInt.asUintN(64, converted);
          for (var i = 0; i < 8; i++) {
            bufSet(b, c.at + (littleEndian ? i : 7 - i),
                   Number(bv & 255n));
            bv >>= 8n;
          }
          return;
        }
        var uv = converted >>> 0;
        if (size === 1) uv = converted & 255;
        for (var j = 0; j < size; j++) {
          bufSet(b, c.at + (littleEndian ? j : size - 1 - j),
                 uv & 255);
          uv = Math.floor(uv / 256);
        }
      }
    };
  }
  [["Int8", 1, true], ["Uint8", 1, false], ["Int16", 2, true],
   ["Uint16", 2, false], ["Int32", 4, true], ["Uint32", 4, false],
   ["BigInt64", 8, true, true], ["BigUint64", 8, false, true]]
    .forEach(function (spec) {
      var pair = dvInt(spec[1], spec[2], spec[3]);
      defMethod(dataViewProto, "get" + spec[0],
        function (offset) {
          return pair.get.call(this, offset, arguments[1],
                               "get" + spec[0]);
        });
      defMethod(dataViewProto, "set" + spec[0],
        function (offset, value) {
          return pair.set.call(this, offset, value,
                               arguments[2], "set" + spec[0]);
        });
    });
  [["Float16", 2], ["Float32", 4], ["Float64", 8]].forEach(function (spec) {
    defMethod(dataViewProto, "get" + spec[0], function (offset) { var le = arguments[1];
      var c = dvBounds(dvOffset(this, offset,
        "DataView get" + spec[0]), spec[1], "get" + spec[0]);
      return bufReadFloat(bufferBrand.get(c.internal.buffer),
                          c.at, spec[1], !!le);
    });
    defMethod(dataViewProto, "set" + spec[0], function (offset, value) { var le = arguments[2];
      var c0 = dvOffset(this, offset, "DataView set" + spec[0]);
      var num = Number(value);
      var c = dvBounds(c0, spec[1], "set" + spec[0]);
      bufWriteFloat(bufferBrand.get(c.internal.buffer),
                    c.at, num, spec[1], !!le);
    });
  });
  iface("DataView", DataView, dataViewProto);

  // ---- structuredClone ----
  function structuredCloneFn(value, options) {
    var transfer = (options && options.transfer) || [];
    for (var ti = 0; ti < transfer.length; ti++) {
      var tv = transfer[ti];
      if (!isArrayBuffer(tv) ||
          bufferBrand.get(tv).detached ||
          transfer.indexOf(tv) !== ti)
        throw new DOMException("Cannot transfer object " +
          "of unsupported type.", "DataCloneError");
    }
    var seen = new Map();
    function clone(v) {
      if (v === null || typeof v !== "object") {
        if (typeof v === "function" || typeof v === "symbol")
          throw new DOMException(
            String(v) + " could not be cloned.", "DataCloneError");
        return v;
      }
      if (seen.has(v)) return seen.get(v);
      var out, i;
      // Brand checks first: engine instanceof on a Proxy view
      // matches every constructor, so Date/RegExp/Map checks
      // must come after the typed-array/ArrayBuffer brands.
      if (isArrayBuffer(v) || isTypedArray(v) || dataViewBrand.has(v)) {
        // handled below in order; fall through
      } else if (v instanceof Date) return new Date(v.getTime());
      else if (v instanceof RegExp) {
        out = new RegExp(v.source, v.flags);
        out.lastIndex = v.lastIndex;
        return out;
      }
      if (isArrayBuffer(v)) {
        var b = bufferBrand.get(v);
        if (b.detached)
          throw new DOMException("An ArrayBuffer is detached " +
            "and could not be cloned.", "DataCloneError");
        out = b.max !== null
          ? new ArrayBuffer(b.len, { maxByteLength: b.max })
          : new ArrayBuffer(b.len);
        bufCopy(bufferBrand.get(out), 0, b, 0, b.len);
        seen.set(v, out);
        if (transfer.indexOf(v) >= 0) bufDetach(b);
        return out;
      }
      if (isTypedArray(v) || dataViewBrand.has(v)) {
        var internal = viewBrand.get(v);
        if (bufferBrand.get(internal.buffer).detached)
          throw new DOMException("An ArrayBuffer is detached " +
            "and could not be cloned.", "DataCloneError");
        if (viewOOB(internal))
          throw new DOMException(
            "[object Object] could not be cloned.",
            "DataCloneError");
        var clonedBuffer = clone(internal.buffer);
        if (dataViewBrand.has(v)) {
          out = internal.tracking
            ? new DataView(clonedBuffer, internal.byteOffset)
            : new DataView(clonedBuffer, internal.byteOffset,
                           internal.byteLength);
        } else if (internal.tracking) {
          out = new internal.ctor(clonedBuffer,
                                  internal.byteOffset);
        } else {
          out = new internal.ctor(clonedBuffer, internal.byteOffset,
                                  internal.length);
        }
        seen.set(v, out);
        return out;
      }
      if (v instanceof Map) {
        out = new Map();
        seen.set(v, out);
        var entries = [];
        v.forEach(function (val, key) {
          entries.push([clone(key), clone(val)]);
        });
        entries.forEach(function (pair) { out.set(pair[0], pair[1]); });
        return out;
      }
      if (v instanceof Set) {
        out = new Set();
        seen.set(v, out);
        var values = [];
        v.forEach(function (val) { values.push(clone(val)); });
        values.forEach(function (val) { out.add(val); });
        return out;
      }
      if (v instanceof Error) {
        out = new Error(v.message);
        out.name = v.name;
        seen.set(v, out);
        Object.keys(v).forEach(function (k) {
          if (k !== "name" && k !== "message") out[k] = clone(v[k]);
        });
        return out;
      }
      if (typeof Blob !== "undefined" && v instanceof Blob) {
        var bb = blobBrand.get(v);
        if (v instanceof File) {
          out = new File([bufferFromBytes(bb.bytes)], bb.name,
                         { type: bb.type, lastModified: bb.lastModified });
        } else {
          out = new Blob([bufferFromBytes(bb.bytes)], { type: bb.type });
        }
        seen.set(v, out);
        return out;
      }
      if (Array.isArray(v)) {
        out = new Array(v.length);
        seen.set(v, out);
        for (i = 0; i < v.length; i++)
          if (i in v) out[i] = clone(v[i]);
        Object.keys(v).forEach(function (k) {
          if (!isIndexProp(k)) out[k] = clone(v[k]);
        });
        return out;
      }
      var proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null)
        throw new DOMException(
          (v.constructor && v.constructor.name || "Object") +
          " could not be cloned.", "DataCloneError");
      out = {};
      seen.set(v, out);
      Object.keys(v).forEach(function (k) { out[k] = clone(v[k]); });
      return out;
    }
    return clone(value);
  }

  // ---- URL / URLSearchParams ----
  // WHATWG percent-encode sets: C0 controls, DEL and
  // non-ASCII always encode, plus the component set given.
  // "%" is in no set, so existing %XX triplets (and bare %)
  // survive verbatim instead of decoding or double-encoding.
  function pctEncode(str, set) {
    var bytes = utf8Encode(str);
    var out = "";
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      var ch = String.fromCharCode(b);
      if (b > 0x1f && b < 0x7f && set.indexOf(ch) < 0) {
        out += ch;
      } else {
        out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
      }
    }
    return out;
  }
  function querySet(scheme) {
    // special-scheme query set adds the apostrophe
    return (scheme in SPECIAL_SCHEMES || scheme === "file")
      ? " \"#<>'" : " \"#<>";
  }
  function pctDecode(str, plusAsSpace) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === "%" && /^[0-9A-Fa-f]{2}$/.test(str.slice(i + 1, i + 3))) {
        bytes.push(parseInt(str.slice(i + 1, i + 3), 16));
        i += 2;
      } else if (ch === "+" && plusAsSpace) {
        bytes.push(32);
      } else {
        var encoded = utf8Encode(ch);
        for (var j = 0; j < encoded.length; j++) bytes.push(encoded[j]);
      }
    }
    return utf8Decode(bytes, false, false, true).text;
  }
  function formEncode(str) {
    var bytes = utf8Encode(str);
    var out = "";
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      var ch = String.fromCharCode(b);
      if (/[A-Za-z0-9*\-._]/.test(ch)) out += ch;
      else if (b === 32) out += "+";
      else out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
    }
    return out;
  }
  var uspBrand = new WeakMap();
  function URLSearchParams(init) {
    requireNew(this, URLSearchParams, "URLSearchParams");
    var list = [];
    if (init !== undefined) {
      if (typeof init === "string" || init === null ||
          typeof init === "number" || typeof init === "boolean" ||
          typeof init === "bigint") {
        var s = String(init);
        s = s.startsWith("?") ? s.slice(1) : s;
        if (s) {
          s.split("&").forEach(function (pair) {
            if (pair === "") return;
            var eq = pair.indexOf("=");
            var name = eq < 0 ? pair : pair.slice(0, eq);
            var value = eq < 0 ? "" : pair.slice(eq + 1);
            list.push([pctDecode(name, true), pctDecode(value, true)]);
          });
        }
      } else if (uspBrand.has(init)) {
        list = uspBrand.get(init).list.map(function (p) { return p.slice(); });
      } else if (typeof init[Symbol.iterator] === "function") {
        for (var pair of init) {
          var arr = Array.from(pair);
          if (arr.length !== 2)
            throw new TypeError(
              "URLSearchParams: sequence element must have length 2");
          list.push([String(arr[0]), String(arr[1])]);
        }
      } else if (typeof init === "object") {
        Object.keys(init).forEach(function (k) {
          list.push([k, String(init[k])]);
        });
      } else {
        throw new TypeError("URLSearchParams: invalid initializer");
      }
    }
    uspBrand.set(this, { list: list, url: null });
  }
  var uspProto = {};
  function uspList(self, what) {
    return brand(uspBrand, self, what).list;
  }
  function uspSync(self) {
    var b = uspBrand.get(self);
    if (b && b.url) {
      var ub = urlBrand.get(b.url);
      var serialized = self.toString();
      ub.search = serialized ? "?" + serialized : "";
    }
  }
  defGetter(uspProto, "size", function () {
    return uspList(this, "URLSearchParams.prototype.size").length;
  });
  defMethod(uspProto, "append", function (name, value) {
    uspList(this, "append").push([String(name), String(value)]);
    uspSync(this);
  });
  defMethod(uspProto, "delete", function (name) {
    var value = arguments[1];
    var b = brand(uspBrand, this, "delete");
    name = String(name);
    b.list = b.list.filter(function (p) {
      return p[0] !== name ||
        (value !== undefined && p[1] !== String(value));
    });
    uspSync(this);
  });
  defMethod(uspProto, "get", function (name) {
    var list = uspList(this, "get");
    name = String(name);
    for (var i = 0; i < list.length; i++)
      if (list[i][0] === name) return list[i][1];
    return null;
  });
  defMethod(uspProto, "getAll", function (name) {
    name = String(name);
    return uspList(this, "getAll")
      .filter(function (p) { return p[0] === name; })
      .map(function (p) { return p[1]; });
  });
  defMethod(uspProto, "has", function (name) {
    var value = arguments[1];
    name = String(name);
    return uspList(this, "has").some(function (p) {
      return p[0] === name &&
        (value === undefined || p[1] === String(value));
    });
  });
  defMethod(uspProto, "set", function (name, value) {
    var b = brand(uspBrand, this, "set");
    name = String(name);
    value = String(value);
    var found = false;
    b.list = b.list.filter(function (p) {
      if (p[0] !== name) return true;
      if (!found) { found = true; p[1] = value; return true; }
      return false;
    });
    if (!found) b.list.push([name, value]);
    uspSync(this);
  });
  defMethod(uspProto, "sort", function () {
    var b = brand(uspBrand, this, "sort");
    b.list = b.list.map(function (p, i) { return [p, i]; })
      .sort(function (a, c) {
        if (a[0][0] < c[0][0]) return -1;
        if (a[0][0] > c[0][0]) return 1;
        return a[1] - c[1];
      })
      .map(function (p) { return p[0]; });
    uspSync(this);
  });
  defMethod(uspProto, "toString", function () {
    return uspList(this, "toString").map(function (p) {
      return formEncode(p[0]) + "=" + formEncode(p[1]);
    }).join("&");
  });
  defMethod(uspProto, "forEach", function (callback) {
    var thisArg = arguments[1];
    if (typeof callback !== "function")
      throw new TypeError("forEach: callback is not a function");
    var list = uspList(this, "forEach").slice();
    for (var i = 0; i < list.length; i++)
      callback.call(thisArg, list[i][1], list[i][0], this);
  });
  defMethod(uspProto, "entries", function () {
    var list = uspList(this, "entries"), i = 0;
    return iteratorOf(function () {
      return i < list.length
        ? { value: list[i++].slice(), done: false }
        : { value: undefined, done: true };
    });
  });
  defMethod(uspProto, "keys", function () {
    var list = uspList(this, "keys"), i = 0;
    return iteratorOf(function () {
      return i < list.length
        ? { value: list[i++][0], done: false }
        : { value: undefined, done: true };
    });
  });
  defMethod(uspProto, "values", function () {
    var list = uspList(this, "values"), i = 0;
    return iteratorOf(function () {
      return i < list.length
        ? { value: list[i++][1], done: false }
        : { value: undefined, done: true };
    });
  });
  Object.defineProperty(uspProto, Symbol.iterator, {
    value: uspProto.entries, writable: true, configurable: true
  });
  iface("URLSearchParams", URLSearchParams, uspProto);

  var SPECIAL_SCHEMES = { http: 80, https: 443, ws: 80, wss: 443, ftp: 21 };
  var urlBrand = new WeakMap();
  // ---- URL host parsing (WHATWG) ----
  // Special schemes: domain-to-ASCII (UTS46-lite: fullwidth
  // and ideographic-dot mapping, soft-hyphen removal, Unicode
  // lowercase, NFC, punycode labels; no bidi/joiner context
  // checks), IPv4 in decimal/octal/hex and short forms, IPv6
  // with canonical compression. Non-special // hosts are
  // opaque hosts: percent-encode the C0 set, keep %XX as-is.
  function punyEncode(label) {
    var cps = [];
    for (var i = 0; i < label.length;) {
      var cp = label.codePointAt(i);
      cps.push(cp);
      i += cp > 0xffff ? 2 : 1;
    }
    var out = "";
    var basic = 0;
    cps.forEach(function (cp) {
      if (cp < 0x80) { out += String.fromCharCode(cp); basic++; }
    });
    var handled = basic;
    if (basic > 0 && handled < cps.length) out += "-";
    var n = 128, delta = 0, bias = 72;
    function adapt(d, numPoints, first) {
      d = first ? Math.floor(d / 700) : Math.floor(d / 2);
      d += Math.floor(d / numPoints);
      var k = 0;
      while (d > 455) { d = Math.floor(d / 35); k += 36; }
      return k + Math.floor(36 * d / (d + 38));
    }
    function digitChar(d) {
      return String.fromCharCode(d < 26 ? 97 + d : 48 + d - 26);
    }
    while (handled < cps.length) {
      var m = Infinity;
      cps.forEach(function (cp) { if (cp >= n && cp < m) m = cp; });
      delta += (m - n) * (handled + 1);
      n = m;
      for (var j = 0; j < cps.length; j++) {
        var cp2 = cps[j];
        if (cp2 < n) delta++;
        else if (cp2 === n) {
          var q = delta;
          for (var k = 36;; k += 36) {
            var t = k <= bias ? 1 : (k >= bias + 26 ? 26 : k - bias);
            if (q < t) break;
            out += digitChar(t + (q - t) % (36 - t));
            q = Math.floor((q - t) / (36 - t));
          }
          out += digitChar(q);
          bias = adapt(delta, handled + 1, handled === basic);
          delta = 0;
          handled++;
        }
      }
      delta++;
      n++;
    }
    return out;
  }

  function punyDecode(label) {
    var output = [];
    var idx = label.lastIndexOf("-");
    var rest = label;
    if (idx >= 0) {
      for (var i = 0; i < idx; i++) output.push(label.charCodeAt(i));
      rest = label.slice(idx + 1);
    }
    var n = 128, i2 = 0, bias = 72, pos = 0;
    function adapt(d, numPoints, first) {
      d = first ? Math.floor(d / 700) : Math.floor(d / 2);
      d += Math.floor(d / numPoints);
      var k = 0;
      while (d > 455) { d = Math.floor(d / 35); k += 36; }
      return k + Math.floor(36 * d / (d + 38));
    }
    function digitValue(ch) {
      var c = ch.charCodeAt(0);
      if (c >= 97 && c <= 122) return c - 97;
      if (c >= 65 && c <= 90) return c - 65;
      if (c >= 48 && c <= 57) return c - 48 + 26;
      return -1;
    }
    while (pos < rest.length) {
      var oldi = i2, w = 1;
      for (var k = 36;; k += 36) {
        if (pos >= rest.length) throw new RangeError("Invalid input");
        var digit = digitValue(rest[pos++]);
        if (digit < 0) throw new RangeError("Invalid input");
        i2 += digit * w;
        var t = k <= bias ? 1 : (k >= bias + 26 ? 26 : k - bias);
        if (digit < t) break;
        w *= (36 - t);
        if (w > 0x7fffffff) throw new RangeError("Overflow");
      }
      var outLen = output.length + 1;
      bias = adapt(i2 - oldi, outLen, oldi === 0);
      if (Math.floor(i2 / outLen) > 0x10ffff - n)
        throw new RangeError("Overflow");
      n += Math.floor(i2 / outLen);
      i2 = i2 % outLen;
      output.splice(i2, 0, n);
      i2++;
    }
    return output.map(function (cp) {
      return String.fromCodePoint(cp);
    }).join("");
  }
  function domainToUnicodeInternal(host) {
    return String(host).split(".").map(function (label) {
      if (/^xn--/i.test(label)) {
        try {
          var suffix = label.slice(4).toLowerCase();
          var decoded = punyDecode(suffix);
          if (punyEncode(decoded).toLowerCase() !== suffix)
            return label;
          return decoded;
        } catch (e) { return label; }
      }
      return label;
    }).join(".");
  }
  function ipv4Number(part) {
    if (part === "") return null;
    var radix = 10, s = part;
    if (/^0[xX]/.test(s)) { radix = 16; s = s.slice(2); }
    else if (s.length >= 2 && s[0] === "0") { radix = 8; s = s.slice(1); }
    if (s === "") return 0;
    var digits = radix === 16 ? /^[0-9A-Fa-f]+$/
      : radix === 8 ? /^[0-7]+$/ : /^[0-9]+$/;
    if (!digits.test(s)) return null;
    return parseInt(s, radix);
  }
  function ipv4Parse(host) {
    var parts = host.split(".");
    if (parts[parts.length - 1] === "") {
      if (parts.length === 1) return null;
      parts.pop();
    }
    if (parts.length > 4) return null;
    var nums = [];
    for (var i = 0; i < parts.length; i++) {
      var v = ipv4Number(parts[i]);
      if (v === null) return null;
      nums.push(v);
    }
    for (var j = 0; j < nums.length - 1; j++)
      if (nums[j] > 255) return null;
    var last = nums[nums.length - 1];
    if (last >= Math.pow(256, 5 - nums.length)) return null;
    var ipv4 = last;
    for (var k = 0; k < nums.length - 1; k++)
      ipv4 += nums[k] * Math.pow(256, 3 - k);
    return [Math.floor(ipv4 / 16777216) % 256,
            Math.floor(ipv4 / 65536) % 256,
            Math.floor(ipv4 / 256) % 256,
            ipv4 % 256].join(".");
  }
  function endsInNumber(host) {
    var parts = host.split(".");
    if (parts[parts.length - 1] === "") {
      if (parts.length === 1) return false;
      parts.pop();
    }
    var last = parts[parts.length - 1];
    if (last !== "" && /^[0-9]+$/.test(last)) return true;
    return ipv4Number(last) !== null;
  }
  function ipv6Parse(s) {
    var v4 = null;
    if (s.indexOf(".") >= 0) {
      var lc = s.lastIndexOf(":");
      if (lc < 0) return null;
      var v4s = s.slice(lc + 1);
      var q = v4s.split(".");
      if (q.length !== 4) return null;
      var bytes = [];
      for (var i = 0; i < 4; i++) {
        if (!/^[0-9]+$/.test(q[i])) return null;
        if (q[i].length > 1 && q[i][0] === "0") return null;
        var b = parseInt(q[i], 10);
        if (b > 255) return null;
        bytes.push(b);
      }
      v4 = [bytes[0] * 256 + bytes[1], bytes[2] * 256 + bytes[3]];
      s = s.slice(0, lc + 1) + "0:0";
    }
    var halves = s.split("::");
    if (halves.length > 2) return null;
    function groups(str) {
      if (str === "") return [];
      var gs = str.split(":");
      var out = [];
      for (var i = 0; i < gs.length; i++) {
        if (!/^[0-9A-Fa-f]{1,4}$/.test(gs[i])) return null;
        out.push(parseInt(gs[i], 16));
      }
      return out;
    }
    var pieces;
    if (halves.length === 2) {
      var left = groups(halves[0]);
      var right = groups(halves[1]);
      if (left === null || right === null) return null;
      if (left.length + right.length >= 8) return null;
      pieces = left.slice();
      while (pieces.length + right.length < 8) pieces.push(0);
      pieces = pieces.concat(right);
    } else {
      pieces = groups(s);
      if (pieces === null || pieces.length !== 8) return null;
    }
    if (v4) { pieces[6] = v4[0]; pieces[7] = v4[1]; }
    return pieces;
  }
  function ipv6Serialize(pieces) {
    var bestStart = -1, bestLen = 0, curStart = -1, curLen = 0;
    for (var i = 0; i < 8; i++) {
      if (pieces[i] === 0) {
        if (curStart < 0) { curStart = i; curLen = 1; }
        else curLen++;
        if (curLen > bestLen) { bestLen = curLen; bestStart = curStart; }
      } else { curStart = -1; curLen = 0; }
    }
    if (bestLen < 2) bestStart = -1;
    var out = "[";
    for (var j = 0; j < 8; j++) {
      if (j === bestStart) {
        out += j === 0 ? "::" : ":";
        j += bestLen - 1;
        if (j >= 7) break;
        continue;
      }
      out += pieces[j].toString(16);
      if (j < 7) out += ":";
    }
    return out + "]";
  }
  function domainToASCII(host) {
    var decoded;
    try { decoded = decodeURIComponent(host); }
    catch (e) { return null; }
    if (/[\u0000-\u0020#%\/:<>?@[\\\]^|\u007f\ufffd\u200c\u200d]/
        .test(decoded)) return null;
    var mapped = "";
    for (var i = 0; i < decoded.length;) {
      var cp = decoded.codePointAt(i);
      i += cp > 0xffff ? 2 : 1;
      if (cp === 0x3002 || cp === 0xff0e || cp === 0xff61) mapped += ".";
      else if (cp === 0x00ad) { /* soft hyphen: removed */ }
      else if (cp >= 0xff01 && cp <= 0xff5e)
        mapped += String.fromCharCode(cp - 0xfee0);
      else mapped += String.fromCodePoint(cp);
    }
    mapped = mapped.toLowerCase().normalize("NFC");
    if (/[\u0000-\u0020#%\/:<>?@[\\\]^|\u007f]/.test(mapped))
      return null;
    return mapped.split(".").map(function (label) {
      return /[^\x00-\x7f]/.test(label)
        ? "xn--" + punyEncode(label) : label;
    }).join(".");
  }
  // Returns the serialized host, or null when invalid.
  function parseHost(host, scheme) {
    if (host.startsWith("[")) {
      if (!host.endsWith("]")) return null;
      var pieces = ipv6Parse(host.slice(1, -1));
      return pieces === null ? null : ipv6Serialize(pieces);
    }
    var special = scheme in SPECIAL_SCHEMES || scheme === "file";
    if (!special) {
      if (/[\u0000-\u0020#\/:<>?@[\\\]^|]/.test(host)) return null;
      return pctEncode(host, "");
    }
    if (host === "") return "";
    var ascii = domainToASCII(host);
    if (ascii === null) return null;
    if (endsInNumber(ascii)) return ipv4Parse(ascii);
    return ascii;
  }
  function parseURL(input, base) {
    input = String(input).replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, "")
      .replace(/[\t\n\r]/g, "");
    var baseParts = null;
    if (base !== undefined && base !== null) {
      baseParts = urlBrand.has(base) ? urlBrand.get(base)
        : parseURL(String(base));
      if (!baseParts) throw new TypeError("Invalid base URL");
    }
    var schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(input);
    if (!schemeMatch) {
      if (!baseParts) return null;
      return resolveRelative(input, baseParts);
    }
    var scheme = schemeMatch[1].toLowerCase();
    var rest = input.slice(schemeMatch[0].length);
    var parts = {
      protocol: scheme + ":", username: "", password: "",
      hostname: "", port: "", pathname: "", search: "", hash: "",
      opaque: false
    };
    // fragment / query split (first # then ? before it)
    var hashIdx = rest.indexOf("#");
    if (hashIdx >= 0) {
      parts.hash = "#" + pctEncode(rest.slice(hashIdx + 1), " \"<>`");
      rest = rest.slice(0, hashIdx);
    }
    var queryIdx = rest.indexOf("?");
    if (queryIdx >= 0) {
      parts.search = "?" + pctEncode(rest.slice(queryIdx + 1),
                                     querySet(scheme));
      rest = rest.slice(0, queryIdx);
    }
    var special = scheme in SPECIAL_SCHEMES || scheme === "file";
    if (special) {
      rest = rest.replace(/\\/g, "/");
      if (scheme !== "file") {
        // Same-scheme reference without // resolves against
        // the base (http:path, http:/path); otherwise any
        // number of leading slashes is skipped (https:///a).
        if (baseParts && baseParts.protocol === parts.protocol &&
            !rest.startsWith("//"))
          return resolveRelative(rest + parts.search + parts.hash,
                                 baseParts);
        rest = rest.replace(/^\/+/, "");
      } else if (!rest.startsWith("//")) {
        // file:a, file:/a, file:c:/a -> file:///a, file:///c:/a
        parts.pathname = normalizePath(
          rest.startsWith("/") ? rest : "/" + rest)
          .replace(/^\/([A-Za-z])\|/, "/$1:");
        return parts;
      } else {
        rest = rest.slice(2);
      }
      var slash = rest.indexOf("/");
      var authority = slash < 0 ? rest : rest.slice(0, slash);
      var path = slash < 0 ? "" : rest.slice(slash);
      if (scheme === "file" && /^[A-Za-z][:|]$/.test(authority)) {
        // file://c:/a is a drive path, not host "c"
        parts.pathname = normalizePath("/" + authority + path)
          .replace(/^\/([A-Za-z])\|/, "/$1:");
        return parts;
      }
      if (!parseAuthority(authority, parts, scheme)) return null;
      parts.pathname = normalizePath(path || "/");
      if (scheme === "file") {
        if (parts.hostname === "localhost") parts.hostname = "";
        // drive letters: /C|/ -> /C:/
        parts.pathname = parts.pathname.replace(/^\/([A-Za-z])\|/, "/$1:");
      }
      return parts;
    }
    if (rest.startsWith("//")) {
      var after = rest.slice(2);
      var slash2 = after.indexOf("/");
      var authority2 = slash2 < 0 ? after : after.slice(0, slash2);
      var path2 = slash2 < 0 ? "" : after.slice(slash2);
      if (!parseAuthority(authority2, parts, scheme)) return null;
      parts.pathname = normalizePath(path2);
      return parts;
    }
    // opaque path (mailto:, data:, blob:, about:)
    parts.opaque = true;
    parts.pathname = pctEncode(rest, ""); // opaque: C0 set only
    return parts;
  }
  function parseAuthority(authority, parts, scheme) {
    var at = authority.lastIndexOf("@");
    var hostport = authority;
    if (at >= 0) {
      var userinfo = authority.slice(0, at);
      hostport = authority.slice(at + 1);
      var colon = userinfo.indexOf(":");
      if (colon >= 0) {
        parts.username = pctEncode(userinfo.slice(0, colon),
          " \"#<>?`^{}/:;=@[\\]|");
        parts.password = pctEncode(userinfo.slice(colon + 1),
          " \"#<>?`^{}/:;=@[\\]|");
      } else {
        parts.username = pctEncode(userinfo,
          " \"#<>?`^{}/:;=@[\\]|");
      }
    }
    var hostStr, portStr = null;
    if (hostport.startsWith("[")) {
      var close = hostport.indexOf("]");
      if (close < 0) return false;
      hostStr = hostport.slice(0, close + 1);
      var tail = hostport.slice(close + 1);
      if (tail.startsWith(":")) portStr = tail.slice(1);
      else if (tail !== "") return false;
    } else {
      var cIdx = hostport.lastIndexOf(":");
      if (cIdx >= 0) {
        hostStr = hostport.slice(0, cIdx);
        portStr = hostport.slice(cIdx + 1);
      } else {
        hostStr = hostport;
      }
    }
    var hostname = parseHost(hostStr, scheme);
    if (hostname === null) return false;
    parts.hostname = hostname;
    // Host setter (parts.keepPort): an absent, empty or
    // invalid port keeps the old port; the hostname still
    // updates. In a fresh parse an invalid port fails.
    if (portStr === null || portStr === "") {
      parts.port = parts.keepPort ? null : "";
    } else if (!/^[0-9]+$/.test(portStr) ||
               parseInt(portStr, 10) > 65535) {
      if (!parts.keepPort) return false;
      parts.port = null;
    } else {
      var portNum = parseInt(portStr, 10);
      parts.port = SPECIAL_SCHEMES[scheme] === portNum
        ? "" : String(portNum);
    }
    if ((scheme in SPECIAL_SCHEMES) && parts.hostname === "")
      return false;
    return true;
  }
  function normalizePath(path) {
    if (!path.startsWith("/")) path = "/" + path;
    var segments = path.split("/");
    var out = [];
    for (var i = 0; i < segments.length; i++) {
      var seg = segments[i];
      var lower = seg.toLowerCase();
      if (lower === ".." || lower === "%2e." || lower === ".%2e" ||
          lower === "%2e%2e") {
        if (out.length > 1) out.pop();
        if (i === segments.length - 1) out.push("");
      } else if (lower === "." || lower === "%2e") {
        if (i === segments.length - 1) out.push("");
      } else {
        out.push(pctEncode(seg, " \"#<>?`^{}"));
      }
    }
    var result = out.join("/");
    return result === "" ? "/" : result;
  }
  function resolveRelative(input, base) {
    var parts = {
      protocol: base.protocol, username: base.username,
      password: base.password, hostname: base.hostname,
      port: base.port, pathname: base.pathname, search: base.search,
      hash: "", opaque: base.opaque
    };
    if (input === "") return parts;
    if (input.startsWith("#")) {
      parts.hash = "#" + pctEncode(input.slice(1), " \"<>`");
      return parts;
    }
    if (input.startsWith("//")) {
      return parseURL(base.protocol + input);
    }
    var rest = input;
    var hashIdx = rest.indexOf("#");
    if (hashIdx >= 0) {
      parts.hash = "#" + pctEncode(rest.slice(hashIdx + 1), " \"<>`");
      rest = rest.slice(0, hashIdx);
    }
    var queryIdx = rest.indexOf("?");
    if (queryIdx >= 0) {
      parts.search = "?" + pctEncode(rest.slice(queryIdx + 1),
        querySet(base.protocol.slice(0, -1)));
      rest = rest.slice(0, queryIdx);
      if (rest === "") return parts;
    } else {
      parts.search = "";
    }
    if (base.opaque)
      return null; // cannot resolve path against opaque base
    if (rest.startsWith("/")) {
      parts.pathname = normalizePath(rest);
    } else {
      var dir = base.pathname.slice(0, base.pathname.lastIndexOf("/") + 1);
      parts.pathname = normalizePath(dir + rest);
    }
    return parts;
  }
  function serializeURL(p) {
    var out = p.protocol;
    if (p.opaque) {
      out += p.pathname;
    } else {
      out += "//";
      if (p.username || p.password) {
        out += p.username;
        if (p.password) out += ":" + p.password;
        out += "@";
      }
      out += p.hostname;
      if (p.port) out += ":" + p.port;
      out += p.pathname;
    }
    out += p.search + p.hash;
    return out;
  }
  function URL(url, base) {
    requireNew(this, URL, "URL");
    var parts = parseURL(url, base);
    if (!parts) throw Object.assign(new TypeError("Invalid URL"),
        { code: "ERR_INVALID_URL" });
    parts.params = new URLSearchParams(
      parts.search ? parts.search.slice(1) : "");
    urlBrand.set(this, parts);
    uspBrand.get(parts.params).url = this;
  }
  var urlProto = {};
  function urlParts(self, what) { return brand(urlBrand, self, what); }
  defGetter(urlProto, "href", function () {
    return serializeURL(urlParts(this, "URL.prototype.href"));
  });
  Object.defineProperty(urlProto, "href", {
    configurable: true, enumerable: false,
    get: Object.getOwnPropertyDescriptor(urlProto, "href").get,
    set: function (value) {
      var parts = parseURL(value);
      if (!parts) throw Object.assign(new TypeError("Invalid URL"),
        { code: "ERR_INVALID_URL" });
      var old = urlParts(this, "URL.prototype.href");
      parts.params = old.params;
      urlBrand.set(this, parts);
      uspBrand.get(parts.params).list = new URLSearchParams(
        parts.search ? parts.search.slice(1) : "").entries ?
        Array.from(new URLSearchParams(
          parts.search ? parts.search.slice(1) : "").entries()) : [];
    }
  });
  defGetter(urlProto, "origin", function () {
    var p = urlParts(this, "URL.prototype.origin");
    var scheme = p.protocol.slice(0, -1);
    if (scheme === "blob") {
      var inner = parseURL(p.pathname);
      return inner ? serializeOrigin(inner) : "null";
    }
    return serializeOrigin(p);
  });
  function serializeOrigin(p) {
    var scheme = p.protocol.slice(0, -1);
    if (!(scheme in SPECIAL_SCHEMES)) return "null";
    return p.protocol + "//" + p.hostname + (p.port ? ":" + p.port : "");
  }
  ["protocol", "username", "password", "host", "hostname", "port",
   "pathname", "search", "hash"].forEach(function (prop) {
    Object.defineProperty(urlProto, prop, {
      configurable: true, enumerable: false,
      get: function () {
        var p = urlParts(this, "URL.prototype." + prop);
        if (prop === "host")
          return p.hostname + (p.port ? ":" + p.port : "");
        return p[prop];
      },
      set: function (value) {
        var p = urlParts(this, "URL.prototype." + prop);
        value = String(value);
        if (prop === "protocol") {
          var m = /^([A-Za-z][A-Za-z0-9+.-]*):?$/.exec(value);
          if (m) p.protocol = m[1].toLowerCase() + ":";
        } else if (prop === "username") {
          if (!p.opaque) p.username = pctEncode(value, " \"#<>?`^{}/:;=@[\\]|");
        } else if (prop === "password") {
          if (!p.opaque) p.password = pctEncode(value, " \"#<>?`^{}/:;=@[\\]|");
        } else if (prop === "host") {
          if (p.opaque) return;
          var scheme = p.protocol.slice(0, -1);
          var tmp = { username: "", password: "", hostname: "",
                      port: "", keepPort: true };
          if (value.indexOf("@") < 0 &&
              parseAuthority(value, tmp, scheme) &&
              !(scheme in SPECIAL_SCHEMES && tmp.hostname === "")) {
            p.hostname = tmp.hostname;
            if (tmp.port !== null) p.port = tmp.port;
          }
        } else if (prop === "hostname") {
          if (p.opaque) return;
          var scheme2 = p.protocol.slice(0, -1);
          var hn = parseHost(value, scheme2);
          if (hn !== null &&
              !(scheme2 in SPECIAL_SCHEMES && hn === ""))
            p.hostname = hn;
        } else if (prop === "port") {
          if (p.opaque) return;
          if (value === "") { p.port = ""; return; }
          if (!/^[0-9]+$/.test(value)) return;
          var n = parseInt(value, 10);
          if (n > 65535) return;
          p.port = SPECIAL_SCHEMES[p.protocol.slice(0, -1)] === n
            ? "" : String(n);
        } else if (prop === "pathname") {
          if (p.opaque) return;
          p.pathname = value === "" ? "/" :
            normalizePath(value.startsWith("/") ? value : "/" + value);
        } else if (prop === "search") {
          p.search = value === "" ? "" :
            "?" + pctEncode(value.startsWith("?") ? value.slice(1) : value,
                            querySet(p.protocol.slice(0, -1)));
          uspBrand.get(p.params).list = Array.from(new URLSearchParams(
            p.search ? p.search.slice(1) : "").entries());
        } else if (prop === "hash") {
          p.hash = value === "" ? "" :
            "#" + pctEncode(value.startsWith("#") ? value.slice(1) : value,
                            " \"<>`");
        }
      }
    });
  });
  defGetter(urlProto, "searchParams", function () {
    return urlParts(this, "URL.prototype.searchParams").params;
  });
  defMethod(urlProto, "toString", function () {
    return serializeURL(urlParts(this, "URL.prototype.toString"));
  });
  defMethod(urlProto, "toJSON", function () {
    return serializeURL(urlParts(this, "URL.prototype.toJSON"));
  });
  iface("URL", URL, urlProto);
  URL.canParse = function canParse(url) {
    var base = arguments[1];
    try { return parseURL(url, base) !== null; }
    catch (e) { return false; }
  };
  URL.parse = function parse(url) {
    var base = arguments[1];
    try { return new URL(url, base); }
    catch (e) { return null; }
  };
  // blob: object URLs (same-process registry)
  var objectUrls = new Map();
  var objectUrlCounter = 0;
  URL.createObjectURL = function createObjectURL(obj) {
    if (!(obj instanceof Blob))
      throw new TypeError("createObjectURL: argument is not a Blob");
    var id = "blob:tok-js/" + (++objectUrlCounter) + "-" +
      bytesToB64(b64ToBytes(hostRandomB64(9) || ""))
        .replace(/[^A-Za-z0-9]/g, "");
    objectUrls.set(id, obj);
    return id;
  };
  URL.revokeObjectURL = function revokeObjectURL(url) {
    objectUrls.delete(String(url));
  };

  // ---- URLPattern ----
  var urlPatternBrand = new WeakMap();
  var PATTERN_COMPONENTS = ["protocol", "username", "password",
    "hostname", "port", "pathname", "search", "hash"];
  function urlPatternError() {
    var err = new TypeError("Failed to construct URLPattern");
    err.code = "ERR_INVALID_URL_PATTERN";
    return err;
  }
  function patternToRegex(pattern, component) {
    // Simplified URLPattern grammar: literals, :name,
    // :name(regex), *, :name*, :name+, :name?, {group} with
    // optional modifier. Enough for common route patterns;
    // full grammar (nested groups, escaping rules) is partial.
    var groups = [];
    var regex = "^";
    var i = 0;
    var segmentChars = component === "pathname" ? "[^/]" :
      component === "hostname" ? "[^./?#]" :
      component === "search" ? "[^&?#]" :
      component === "hash" ? "[^#]" :
      component === "protocol" ? "[^:/?#]" :
      component === "username" || component === "password"
        ? "[^@/?#]" :
      component === "port" ? "[0-9]" : "[^/?#]";
    function readName() {
      var name = "";
      while (i < pattern.length && /[A-Za-z0-9_$]/.test(pattern[i]))
        name += pattern[i++];
      return name;
    }
    function readRegex() {
      // pattern[i] === "("
      var depth = 0, start = i;
      while (i < pattern.length) {
        if (pattern[i] === "\\") { i += 2; continue; }
        if (pattern[i] === "(") depth++;
        else if (pattern[i] === ")") {
          depth--;
          if (depth === 0) { i++; break; }
        }
        i++;
      }
      if (depth !== 0)
        throw urlPatternError();
      return pattern.slice(start + 1, i - 1);
    }
    function modifier() {
      var ch = pattern[i];
      if (ch === "*" || ch === "+" || ch === "?") { i++; return ch; }
      return "";
    }
    function addGroup(name, inner, mod) {
      var capture = "(" + inner + ")";
      if (mod === "?") regex += "(?:" + capture + ")?";
      else if (mod === "*") regex += "(?:" + capture + "(?:/.*)?)?";
      else if (mod === "+") regex += capture + "(?:/.*)?";
      else regex += capture;
      var gname = name || String(groups.length);
      if (groups.indexOf(gname) >= 0)
        throw urlPatternError();
      groups.push(gname);
    }
    while (i < pattern.length) {
      var ch = pattern[i];
      if (ch === "/" && pattern[i + 1] === ":" &&
          component === "pathname") {
        // /:name? and /:name* make the slash optional too;
        // /:name+ captures across segments
        var saveI = i;
        i += 2;
        var segName = readName();
        var segInner = segmentChars + "+?";
        if (pattern[i] === "(") segInner = readRegex();
        var segMod = modifier();
        if (segName && (segMod === "?" || segMod === "*" ||
                        segMod === "+")) {
          if (groups.indexOf(segName) >= 0)
            throw urlPatternError();
          groups.push(segName);
          if (segMod === "?")
            regex += "(?:/(" + segInner + "))?";
          else if (segMod === "*")
            regex += "(?:/(.*))?";
          else
            regex += "/(.+)";
          continue;
        }
        i = saveI;
      }
      if (ch === ":") {
        i++;
        var name = readName();
        if (!name && pattern[i] !== "(")
          throw urlPatternError();
        var inner = segmentChars + "+?";
        if (pattern[i] === "(") inner = readRegex();
        addGroup(name, inner, modifier());
      } else if (ch === "*") {
        i++;
        addGroup(null, ".*", "");
      } else if (ch === "{") {
        i++;
        var groupText = "";
        var depth = 1;
        while (i < pattern.length && depth > 0) {
          if (pattern[i] === "{") depth++;
          else if (pattern[i] === "}") {
            depth--;
            if (depth === 0) { i++; break; }
          }
          groupText += pattern[i++];
        }
        if (depth !== 0)
          throw urlPatternError();
        var sub = patternToRegex(groupText, component);
        var mod = modifier();
        var subRegex = sub.regex.slice(1, -1);
        if (mod === "?" || mod === "*")
          regex += "(?:" + subRegex + ")" + mod;
        else if (mod === "+") regex += "(?:" + subRegex + ")+";
        else regex += subRegex;
        groups = groups.concat(sub.groups);
      } else if (ch === "(") {
        var innerRe = readRegex();
        addGroup(null, innerRe, modifier());
      } else if (ch === "}" || ch === ")") {
        throw urlPatternError();
      } else if (ch === "\\") {
        i++;
        if (i < pattern.length)
          regex += pattern[i++].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      } else {
        regex += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        i++;
      }
    }
    regex += "$";
    return { regex: regex, groups: groups };
  }
  function URLPattern(input, baseURL) {
    requireNew(this, URLPattern, "URLPattern");
    var init = {};
    if (typeof input === "string") {
      // Split a pattern URL into components at the usual joints.
      var rest = input;
      var hashIdx = rest.indexOf("#");
      if (hashIdx >= 0) {
        init.hash = rest.slice(hashIdx + 1);
        rest = rest.slice(0, hashIdx);
      }
      var queryIdx = rest.indexOf("?");
      // '?' may be a modifier; only treat as search joint when
      // followed by pattern text without '/' before it... keep
      // simple: first '?' after the path start is the joint
      // unless it directly follows a group/name modifier spot.
      if (queryIdx >= 0 && rest[queryIdx - 1] !== "}" &&
          !/[A-Za-z0-9_$]$/.test(rest.slice(0, queryIdx))) {
        init.search = rest.slice(queryIdx + 1);
        rest = rest.slice(0, queryIdx);
      }
      var schemeEnd = rest.indexOf("://");
      if (schemeEnd >= 0) {
        init.protocol = rest.slice(0, schemeEnd);
        rest = rest.slice(schemeEnd + 3);
        var slash = rest.indexOf("/");
        var authority = slash < 0 ? rest : rest.slice(0, slash);
        init.pathname = slash < 0 ? "" : rest.slice(slash);
        var at = authority.lastIndexOf("@");
        if (at >= 0) {
          var userinfo = authority.slice(0, at);
          authority = authority.slice(at + 1);
          var colon = userinfo.indexOf(":");
          init.username = colon < 0 ? userinfo : userinfo.slice(0, colon);
          init.password = colon < 0 ? "" : userinfo.slice(colon + 1);
        }
        var portColon = authority.lastIndexOf(":");
        if (portColon >= 0 && !authority.endsWith("]")) {
          init.hostname = authority.slice(0, portColon);
          init.port = authority.slice(portColon + 1);
        } else {
          init.hostname = authority;
          init.port = "";
        }
      } else if (rest.includes(":")) {
        var c = rest.indexOf(":");
        init.protocol = rest.slice(0, c);
        init.pathname = rest.slice(c + 1);
      } else {
        init.pathname = rest;
      }
      if (baseURL !== undefined) init.baseURL = String(baseURL);
    } else if (input !== null && typeof input === "object") {
      PATTERN_COMPONENTS.forEach(function (c) {
        if (input[c] !== undefined) init[c] = String(input[c]);
      });
      if (input.baseURL !== undefined) init.baseURL = String(input.baseURL);
      if (baseURL !== undefined)
        throw new TypeError(
          "URLPattern: baseURL argument not allowed with object input");
    } else {
      throw new TypeError("URLPattern: invalid input");
    }
    if (init.baseURL !== undefined) {
      var base = parseURL(init.baseURL);
      if (!base) throw new TypeError("URLPattern: invalid baseURL");
      var defaults = {
        protocol: base.protocol.slice(0, -1), username: base.username,
        password: base.password, hostname: base.hostname,
        port: base.port, pathname: base.pathname,
        search: base.search.slice(1), hash: base.hash.slice(1)
      };
      PATTERN_COMPONENTS.forEach(function (c) {
        if (init[c] === undefined) init[c] = defaults[c];
      });
      if (init.pathname && !init.pathname.startsWith("/") &&
          !init.pathname.startsWith("*") && !init.pathname.startsWith("{") &&
          !init.pathname.startsWith(":") && !init.pathname.startsWith("(")) {
        var dir = base.pathname.slice(0, base.pathname.lastIndexOf("/") + 1);
        init.pathname = normalizePath(dir + init.pathname);
      }
    }
    if (init.search !== undefined && init.search.startsWith("?"))
      init.search = init.search.slice(1);
    if (init.hash !== undefined && init.hash.startsWith("#"))
      init.hash = init.hash.slice(1);
    var compiled = {};
    PATTERN_COMPONENTS.forEach(function (c) {
      var pattern = init[c] === undefined ? "*" : init[c];
      if (c === "protocol" && /[*+?]$/.test(pattern) &&
          pattern !== "*")
        throw urlPatternError();
      var built;
      try {
        built = patternToRegex(pattern, c);
        new RegExp(built.regex);
      } catch (e) {
        if (e && e.message === "Failed to construct URLPattern")
          throw e;
        var err = new TypeError("Failed to construct URLPattern");
        err.code = "ERR_INVALID_URL_PATTERN";
        throw err;
      }
      compiled[c] = {
        pattern: pattern, groups: built.groups,
        regex: new RegExp(built.regex)
      };
    });
    urlPatternBrand.set(this, compiled);
  }
  var urlPatternProto = {};
  PATTERN_COMPONENTS.forEach(function (c) {
    defGetter(urlPatternProto, c, function () {
      return brand(urlPatternBrand, this, "URLPattern.prototype." + c)[c].pattern;
    });
  });
  function patternInputParts(input, baseURL) {
    if (input !== null && typeof input === "object" &&
        !(input instanceof URL)) {
      var parts = {
        protocol: "", username: "", password: "", hostname: "",
        port: "", pathname: "", search: "", hash: ""
      };
      PATTERN_COMPONENTS.forEach(function (c) {
        if (input[c] !== undefined) parts[c] = String(input[c]);
      });
      if (input.baseURL !== undefined || baseURL !== undefined) {
        var base = parseURL(String(
          baseURL !== undefined ? baseURL : input.baseURL));
        if (!base) throw new TypeError("URLPattern: invalid baseURL");
        var defaults = {
          protocol: base.protocol.slice(0, -1), username: base.username,
          password: base.password, hostname: base.hostname,
          port: base.port, pathname: base.pathname,
          search: base.search.slice(1), hash: base.hash.slice(1)
        };
        PATTERN_COMPONENTS.forEach(function (c) {
          if (input[c] === undefined) parts[c] = defaults[c];
        });
      }
      return parts;
    }
    var url = input instanceof URL ? input : new URL(input, baseURL);
    var p = urlBrand.get(url);
    return {
      protocol: p.protocol.slice(0, -1), username: p.username,
      password: p.password, hostname: p.hostname, port: p.port,
      pathname: p.pathname, search: p.search.slice(1),
      hash: p.hash.slice(1)
    };
  }
  defGetter(urlPatternProto, "hasRegExpGroups", function () {
    var compiled = brand(urlPatternBrand, this,
      "URLPattern.prototype.hasRegExpGroups");
    return PATTERN_COMPONENTS.some(function (c) {
      return /(^|[^\\])\(/.test(compiled[c].pattern);
    });
  });
  defMethod(urlPatternProto, "test", function (input, baseURL) {
    var compiled = brand(urlPatternBrand, this, "URLPattern.prototype.test");
    var parts;
    try { parts = patternInputParts(input, baseURL); }
    catch (e) { return false; }
    return PATTERN_COMPONENTS.every(function (c) {
      return compiled[c].regex.test(parts[c]);
    });
  });
  defMethod(urlPatternProto, "exec", function (input, baseURL) {
    var compiled = brand(urlPatternBrand, this, "URLPattern.prototype.exec");
    var parts;
    try { parts = patternInputParts(input, baseURL); }
    catch (e) { return null; }
    var result = { inputs: [input] };
    if (baseURL !== undefined) result.inputs.push(baseURL);
    for (var i = 0; i < PATTERN_COMPONENTS.length; i++) {
      var c = PATTERN_COMPONENTS[i];
      var m = compiled[c].regex.exec(parts[c]);
      if (!m) return null;
      var groups = {};
      compiled[c].groups.forEach(function (name, gi) {
        groups[name] = m[gi + 1];
      });
      result[c] = { input: parts[c], groups: groups };
    }
    return result;
  });
  iface("URLPattern", URLPattern, urlPatternProto);

  // ---- AbortController / AbortSignal ----
  var abortSignalBrand = new WeakMap();
  function makeAbortSignal() {
    var signal = Object.create(abortSignalProto);
    initEventTarget(signal);
    abortSignalBrand.set(signal, { aborted: false, reason: undefined });
    return signal;
  }
  function abortSignalFire(signal, reason) {
    var b = abortSignalBrand.get(signal);
    if (b.aborted) return;
    b.aborted = true;
    b.reason = reason === undefined
      ? new DOMException("This operation was aborted", "AbortError")
      : reason;
    signal.dispatchEvent(new Event("abort"));
  }
  function AbortSignal() {
    throw new TypeError("AbortSignal: illegal constructor");
  }
  var abortSignalProto = Object.create(eventTargetProto);
  defGetter(abortSignalProto, "aborted", function () {
    return brand(abortSignalBrand, this, "AbortSignal.prototype.aborted").aborted;
  });
  defGetter(abortSignalProto, "reason", function () {
    var b = brand(abortSignalBrand, this, "AbortSignal.prototype.reason");
    return b.aborted ? b.reason : undefined;
  });
  defMethod(abortSignalProto, "throwIfAborted", function () {
    var b = brand(abortSignalBrand, this, "AbortSignal.prototype.throwIfAborted");
    if (b.aborted) throw b.reason;
  });
  iface("AbortSignal", AbortSignal, abortSignalProto);
  defHandlerProp(abortSignalProto, "onabort", "abort");
  AbortSignal.abort = function abort() {
    var reason = arguments[0];
    var signal = makeAbortSignal();
    abortSignalFire(signal, reason);
    return signal;
  };
  AbortSignal.timeout = function timeout(ms) {
    var signal = makeAbortSignal();
    ms = Number(ms);
    if (!isFinite(ms) || ms < 0) ms = 0;
    setTimeoutUnref(function () {
      abortSignalFire(signal,
        new DOMException("The operation timed out", "TimeoutError"));
    }, ms);
    return signal;
  };
  AbortSignal.any = function any(signals) {
    var out = makeAbortSignal();
    var list = Array.from(signals);
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!(s instanceof AbortSignal))
        throw new TypeError("AbortSignal.any: not an AbortSignal");
      if (s.aborted) {
        abortSignalFire(out, s.reason);
        return out;
      }
    }
    list.forEach(function (s) {
      s.addEventListener("abort", function () {
        abortSignalFire(out, s.reason);
      }, { once: true });
    });
    return out;
  };
  var abortControllerBrand = new WeakMap();
  function AbortController() {
    requireNew(this, AbortController, "AbortController");
    abortControllerBrand.set(this, { signal: makeAbortSignal() });
  }
  var abortControllerProto = {};
  defGetter(abortControllerProto, "signal", function () {
    return brand(abortControllerBrand, this,
      "AbortController.prototype.signal").signal;
  });
  defMethod(abortControllerProto, "abort", function () {
    var reason = arguments[0];
    var b = brand(abortControllerBrand, this,
      "AbortController.prototype.abort");
    abortSignalFire(b.signal, reason);
  });
  iface("AbortController", AbortController, abortControllerProto);

  // ---- Headers ----
  var headersBrand = new WeakMap();
  function normalizeHeaderName(name, method) {
    name = String(name);
    if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name))
      throw new TypeError("Headers." + (method || "append") +
        ": \"" + name + "\" is an invalid header name.");
    return name.toLowerCase();
  }
  function normalizeHeaderValue(value, method) {
    value = String(value).replace(/^[\t ]+|[\t ]+$/g, "");
    if (/[\0\r\n]/.test(value))
      throw new TypeError("Headers." + (method || "append") +
        ": \"" + value + "\" is an invalid header value.");
    return value;
  }
  function Headers(init) {
    requireNew(this, Headers, "Headers");
    headersBrand.set(this, { list: [] }); // [name, value], set-cookie split
    if (init === undefined || init === null) return;
    if (headersBrand.has(init)) {
      var self = this;
      headersBrand.get(init).list.forEach(function (p) {
        self.append(p[0], p[1]);
      });
    } else if (typeof init[Symbol.iterator] === "function") {
      var self2 = this;
      for (var pair of init) {
        var arr = Array.from(pair);
        if (arr.length !== 2)
          throw new TypeError("Headers: sequence element must have length 2");
        self2.append(arr[0], arr[1]);
      }
    } else if (typeof init === "object") {
      var self3 = this;
      Object.keys(init).forEach(function (k) { self3.append(k, init[k]); });
    } else {
      throw new TypeError("Headers: invalid initializer");
    }
  }
  var headersProto = {};
  function headersList(self, what) {
    return brand(headersBrand, self, what).list;
  }
  defMethod(headersProto, "append", function (name, value) {
    var list = headersList(this, "Headers.prototype.append");
    name = normalizeHeaderName(name, "append");
    value = normalizeHeaderValue(value, "append");
    if (name === "set-cookie") { list.push([name, value]); return; }
    for (var i = 0; i < list.length; i++) {
      if (list[i][0] === name) {
        list[i][1] = list[i][1] + ", " + value;
        return;
      }
    }
    list.push([name, value]);
  });
  defMethod(headersProto, "set", function (name, value) {
    var b = brand(headersBrand, this, "Headers.prototype.set");
    name = normalizeHeaderName(name, "set");
    value = normalizeHeaderValue(value, "set");
    var found = false;
    b.list = b.list.filter(function (p) {
      if (p[0] !== name) return true;
      if (!found) { found = true; p[1] = value; return true; }
      return false;
    });
    if (!found) b.list.push([name, value]);
  });
  defMethod(headersProto, "get", function (name) {
    name = normalizeHeaderName(name, "get");
    var values = headersList(this, "Headers.prototype.get")
      .filter(function (p) { return p[0] === name; })
      .map(function (p) { return p[1]; });
    return values.length ? values.join(", ") : null;
  });
  defMethod(headersProto, "getSetCookie", function () {
    return headersList(this, "Headers.prototype.getSetCookie")
      .filter(function (p) { return p[0] === "set-cookie"; })
      .map(function (p) { return p[1]; });
  });
  defMethod(headersProto, "has", function (name) {
    name = normalizeHeaderName(name, "has");
    return headersList(this, "Headers.prototype.has")
      .some(function (p) { return p[0] === name; });
  });
  defMethod(headersProto, "delete", function (name) {
    var b = brand(headersBrand, this, "Headers.prototype.delete");
    name = normalizeHeaderName(name, "delete");
    b.list = b.list.filter(function (p) { return p[0] !== name; });
  });
  function sortedHeaders(list) {
    // Spec iteration: sorted by name, set-cookie entries split,
    // others combined.
    var combined = new Map();
    list.forEach(function (p) {
      if (p[0] === "set-cookie") {
        if (!combined.has(p[0])) combined.set(p[0], []);
        combined.get(p[0]).push(p[1]);
      } else if (combined.has(p[0])) {
        combined.get(p[0])[0] += ", " + p[1];
      } else {
        combined.set(p[0], [p[1]]);
      }
    });
    var names = Array.from(combined.keys()).sort();
    var out = [];
    names.forEach(function (name) {
      combined.get(name).forEach(function (value) {
        out.push([name, value]);
      });
    });
    return out;
  }
  defMethod(headersProto, "entries", function () {
    var list = sortedHeaders(headersList(this, "Headers.prototype.entries"));
    var i = 0;
    return iteratorOf(function () {
      return i < list.length
        ? { value: list[i++].slice(), done: false }
        : { value: undefined, done: true };
    });
  });
  defMethod(headersProto, "keys", function () {
    var it = this.entries();
    return iteratorOf(function () {
      var r = it.next();
      return r.done ? r : { value: r.value[0], done: false };
    });
  });
  defMethod(headersProto, "values", function () {
    var it = this.entries();
    return iteratorOf(function () {
      var r = it.next();
      return r.done ? r : { value: r.value[1], done: false };
    });
  });
  defMethod(headersProto, "forEach", function (callback) {
    var thisArg = arguments[1];
    if (typeof callback !== "function")
      throw new TypeError("forEach: callback is not a function");
    var list = sortedHeaders(headersList(this, "Headers.prototype.forEach"));
    for (var i = 0; i < list.length; i++)
      callback.call(thisArg, list[i][1], list[i][0], this);
  });
  Object.defineProperty(headersProto, Symbol.iterator, {
    value: headersProto.entries, writable: true, configurable: true
  });
  iface("Headers", Headers, headersProto);

  // ---- Blob / File ----
  var blobBrand = new WeakMap();
  function blobPartBytes(part) {
    if (typeof part === "string") return utf8Encode(part);
    if (blobBrand.has(part)) return blobBrand.get(part).bytes.slice();
    if (isArrayBuffer(part)) {
      if (bufferBrand.get(part).detached)
        throw new TypeError("Cannot perform Construct " +
          "on a detached ArrayBuffer");
      return toBytes(part, "Blob part");
    }
    if (isTypedArray(part)) {
      if (viewOOB(viewBrand.get(part)))
        throw new TypeError("Cannot perform ArrayBuffer." +
          "prototype.slice on a detached ArrayBuffer");
      return toBytes(part, "Blob part");
    }
    if (dataViewBrand.has(part)) {
      if (viewOOB(viewBrand.get(part)))
        throw new TypeError("Cannot perform get DataView." +
          "prototype.byteOffset on a detached ArrayBuffer");
      return toBytes(part, "Blob part");
    }
    return utf8Encode(String(part));
  }
  function normalizeBlobType(type) {
    if (type === undefined) return "";
    type = String(type);
    if (/[^\x20-\x7e]/.test(type)) return "";
    return type.toLowerCase();
  }
  function Blob(parts, options) {
    requireNew(this, Blob, "Blob");
    var bytes = [];
    if (parts !== undefined && parts !== null) {
      if (typeof parts[Symbol.iterator] !== "function")
        throw new TypeError("Blob: parts is not iterable");
      for (var part of parts) bytes = bytes.concat(blobPartBytes(part));
    }
    blobBrand.set(this, {
      bytes: bytes,
      type: normalizeBlobType(options && options.type),
      name: undefined, lastModified: undefined
    });
  }
  var blobProto = {};
  defGetter(blobProto, "size", function () {
    return brand(blobBrand, this, "Blob.prototype.size").bytes.length;
  });
  defGetter(blobProto, "type", function () {
    return brand(blobBrand, this, "Blob.prototype.type").type;
  });
  defMethod(blobProto, "slice", function () {
    var start = arguments[0];
    var end = arguments[1];
    var contentType = arguments[2];
    var b = brand(blobBrand, this, "Blob.prototype.slice");
    var len = b.bytes.length;
    var from = start === undefined ? 0 :
      clampIndex(toIntegerOrInfinity(start), len);
    var to = end === undefined ? len :
      clampIndex(toIntegerOrInfinity(end), len);
    var out = new Blob([], { type: normalizeBlobType(contentType) });
    blobBrand.get(out).bytes = b.bytes.slice(from, Math.max(from, to));
    return out;
  });
  defMethod(blobProto, "text", function () {
    var b = brand(blobBrand, this, "Blob.prototype.text");
    return Promise.resolve(
      utf8Decode(b.bytes, false, false, false).text);
  });
  defMethod(blobProto, "arrayBuffer", function () {
    var b = brand(blobBrand, this, "Blob.prototype.arrayBuffer");
    return Promise.resolve(bufferFromBytes(b.bytes));
  });
  defMethod(blobProto, "bytes", function () {
    var b = brand(blobBrand, this, "Blob.prototype.bytes");
    return Promise.resolve(new Uint8ArrayCtor(b.bytes));
  });
  defMethod(blobProto, "stream", function () {
    var b = brand(blobBrand, this, "Blob.prototype.stream");
    var bytes = b.bytes.slice();
    var sent = false;
    return new ReadableStream({
      pull: function (controller) {
        if (!sent) {
          sent = true;
          if (bytes.length) controller.enqueue(new Uint8ArrayCtor(bytes));
        }
        controller.close();
      }
    });
  });
  defMethod(blobProto, "textStream", function () {
    brand(blobBrand, this, "Blob.prototype.textStream");
    return this.stream().pipeThrough(new TextDecoderStream());
  });
  iface("Blob", Blob, blobProto);

  function File(parts, name, options) {
    requireNew(this, File, "File");
    if (arguments.length < 2)
      throw new TypeError("File constructor: name is required");
    Blob.call(this, parts, options);
    var b = blobBrand.get(this);
    b.name = String(name);
    b.lastModified = options && options.lastModified !== undefined
      ? Number(options.lastModified) : Date.now();
  }
  var fileProto = Object.create(blobProto);
  defGetter(fileProto, "name", function () {
    return brand(blobBrand, this, "File.prototype.name").name;
  });
  defGetter(fileProto, "lastModified", function () {
    return brand(blobBrand, this, "File.prototype.lastModified").lastModified;
  });
  iface("File", File, fileProto);
  Object.setPrototypeOf(File, Blob);

  // ---- FormData ----
  var formDataBrand = new WeakMap();
  function FormData() {
    requireNew(this, FormData, "FormData");
    formDataBrand.set(this, { list: [] }); // [name, value, filename?]
  }
  var formDataProto = {};
  function formDataValue(value, filename) {
    if (blobBrand.has(value)) {
      var b = blobBrand.get(value);
      var name = filename !== undefined ? String(filename) :
        (b.name !== undefined ? b.name : "blob");
      if (value instanceof File && filename === undefined) return value;
      return new File([bufferFromBytes(b.bytes)], name,
                      { type: b.type, lastModified: b.lastModified });
    }
    return String(value);
  }
  defMethod(formDataProto, "append", function (name, value) {
    var filename = arguments[2];
    brand(formDataBrand, this, "FormData.prototype.append").list
      .push([String(name), formDataValue(value, filename)]);
  });
  defMethod(formDataProto, "set", function (name, value) {
    var filename = arguments[2];
    var b = brand(formDataBrand, this, "FormData.prototype.set");
    name = String(name);
    var found = false;
    var converted = formDataValue(value, filename);
    b.list = b.list.filter(function (p) {
      if (p[0] !== name) return true;
      if (!found) { found = true; p[1] = converted; return true; }
      return false;
    });
    if (!found) b.list.push([name, converted]);
  });
  defMethod(formDataProto, "get", function (name) {
    name = String(name);
    var list = brand(formDataBrand, this, "FormData.prototype.get").list;
    for (var i = 0; i < list.length; i++)
      if (list[i][0] === name) return list[i][1];
    return null;
  });
  defMethod(formDataProto, "getAll", function (name) {
    name = String(name);
    return brand(formDataBrand, this, "FormData.prototype.getAll").list
      .filter(function (p) { return p[0] === name; })
      .map(function (p) { return p[1]; });
  });
  defMethod(formDataProto, "has", function (name) {
    name = String(name);
    return brand(formDataBrand, this, "FormData.prototype.has").list
      .some(function (p) { return p[0] === name; });
  });
  defMethod(formDataProto, "delete", function (name) {
    var b = brand(formDataBrand, this, "FormData.prototype.delete");
    name = String(name);
    b.list = b.list.filter(function (p) { return p[0] !== name; });
  });
  defMethod(formDataProto, "entries", function () {
    var list = brand(formDataBrand, this, "FormData.prototype.entries").list;
    var i = 0;
    return iteratorOf(function () {
      return i < list.length
        ? { value: list[i++].slice(), done: false }
        : { value: undefined, done: true };
    });
  });
  defMethod(formDataProto, "keys", function () {
    var it = this.entries();
    return iteratorOf(function () {
      var r = it.next();
      return r.done ? r : { value: r.value[0], done: false };
    });
  });
  defMethod(formDataProto, "values", function () {
    var it = this.entries();
    return iteratorOf(function () {
      var r = it.next();
      return r.done ? r : { value: r.value[1], done: false };
    });
  });
  defMethod(formDataProto, "forEach", function (callback) {
    var thisArg = arguments[1];
    if (typeof callback !== "function")
      throw new TypeError("forEach: callback is not a function");
    var list = brand(formDataBrand, this, "FormData.prototype.forEach")
      .list.slice();
    for (var i = 0; i < list.length; i++)
      callback.call(thisArg, list[i][1], list[i][0], this);
  });
  Object.defineProperty(formDataProto, Symbol.iterator, {
    value: formDataProto.entries, writable: true, configurable: true
  });
  iface("FormData", FormData, formDataProto);

  function encodeMultipart(formData, boundary) {
    var bytes = [];
    function pushStr(s) { bytes = bytes.concat(utf8Encode(s)); }
    formDataBrand.get(formData).list.forEach(function (pair) {
      pushStr("--" + boundary + "\r\n");
      var name = pair[0].replace(/"/g, "%22")
        .replace(/\r/g, "%0D").replace(/\n/g, "%0A");
      if (blobBrand.has(pair[1])) {
        var b = blobBrand.get(pair[1]);
        var filename = (b.name || "blob").replace(/"/g, "%22")
          .replace(/\r/g, "%0D").replace(/\n/g, "%0A");
        pushStr("Content-Disposition: form-data; name=\"" + name +
          "\"; filename=\"" + filename + "\"\r\n");
        pushStr("Content-Type: " +
          (b.type || "application/octet-stream") + "\r\n\r\n");
        bytes = bytes.concat(b.bytes);
        pushStr("\r\n");
      } else {
        pushStr("Content-Disposition: form-data; name=\"" + name +
          "\"\r\n\r\n");
        pushStr(String(pair[1]));
        pushStr("\r\n");
      }
    });
    pushStr("--" + boundary + "--\r\n");
    return bytes;
  }
  function parseMultipart(bytes, boundary) {
    var fd = new FormData();
    var text = "";
    for (var i = 0; i < bytes.length; i++)
      text += String.fromCharCode(bytes[i]);
    var parts = text.split("--" + boundary);
    parts.forEach(function (part) {
      if (!part.startsWith("\r\n")) return;
      part = part.slice(2);
      var headerEnd = part.indexOf("\r\n\r\n");
      if (headerEnd < 0) return;
      var headerText = part.slice(0, headerEnd);
      var body = part.slice(headerEnd + 4);
      if (body.endsWith("\r\n")) body = body.slice(0, -2);
      var nameMatch = /name="([^"]*)"/.exec(headerText);
      if (!nameMatch) return;
      var filenameMatch = /filename="([^"]*)"/.exec(headerText);
      var typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headerText);
      if (filenameMatch) {
        var fileBytes = [];
        for (var j = 0; j < body.length; j++)
          fileBytes.push(body.charCodeAt(j) & 255);
        fd.append(nameMatch[1],
          new File([bufferFromBytes(fileBytes)], filenameMatch[1],
                   { type: typeMatch ? typeMatch[1].trim() : "" }));
      } else {
        fd.append(nameMatch[1],
          utf8Decode(body.split("").map(function (ch) {
            return ch.charCodeAt(0) & 255;
          }), false, false, true).text);
      }
    });
    return fd;
  }

  // ---- Request / Response / fetch ----
  // Body extraction shared shape: {bytes, contentType|null}
  function extractBody(body) {
    if (body === null || body === undefined) return null;
    if (typeof body === "string")
      return { bytes: utf8Encode(body),
               contentType: "text/plain;charset=UTF-8" };
    if (uspBrand.has(body))
      return { bytes: utf8Encode(body.toString()),
               contentType: "application/x-www-form-urlencoded;charset=UTF-8" };
    if (blobBrand.has(body)) {
      var b = blobBrand.get(body);
      return { bytes: b.bytes.slice(),
               contentType: b.type || null };
    }
    if (formDataBrand.has(body)) {
      var boundary = "----tok-js-formdata-" +
        bytesToB64(b64ToBytes(hostRandomB64(12) || ""))
          .replace(/[^A-Za-z0-9]/g, "");
      return { bytes: encodeMultipart(body, boundary),
               contentType: "multipart/form-data; boundary=" + boundary };
    }
    if (isArrayBuffer(body) || isTypedArray(body) || dataViewBrand.has(body))
      return { bytes: toBytes(body, "body"), contentType: null };
    if (readableBrand.has(body))
      return { bytes: null, stream: body, contentType: null };
    throw new TypeError("Unsupported body type");
  }
  var requestBrand = new WeakMap();
  var NORMALIZE_METHODS = ["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"];
  function normalizeMethod(method) {
    method = String(method);
    if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(method))
      throw new TypeError("Invalid method: " + method);
    var upper = method.toUpperCase();
    return NORMALIZE_METHODS.indexOf(upper) >= 0 ? upper : method;
  }
  function Request(input, init) {
    requireNew(this, Request, "Request");
    init = init || {};
    var url, method = "GET", headers = new Headers(),
        body = null, signal = null, redirect = "follow",
        credentials = "same-origin", mode = "cors", cache = "default",
        referrer = "about:client", referrerPolicy = "",
        integrity = "", keepalive = false, duplex = "half";
    if (requestBrand.has(input)) {
      var ib = requestBrand.get(input);
      url = ib.url;
      method = ib.method;
      headers = new Headers(ib.headers);
      body = ib.bodyStream ? { bytes: null, stream: ib.bodyStream,
                               contentType: null }
        : ib.bodyBytes ? { bytes: ib.bodyBytes.slice(),
                           contentType: null } : null;
      signal = ib.signal;
      redirect = ib.redirect;
      credentials = ib.credentials;
      mode = ib.mode;
      cache = ib.cache;
      referrer = ib.referrer;
      referrerPolicy = ib.referrerPolicy;
      integrity = ib.integrity;
      keepalive = ib.keepalive;
      duplex = ib.duplex;
      if (ib.bodyUsed && init.body === undefined)
        throw new TypeError("Cannot construct a Request with a Request object that has already been used.");
    } else {
      url = new URL(String(input)).href;
    }
    if (init.method !== undefined) method = normalizeMethod(init.method);
    if (init.headers !== undefined) headers = new Headers(init.headers);
    if (init.signal !== undefined) signal = init.signal;
    if (init.redirect !== undefined) redirect = String(init.redirect);
    if (init.credentials !== undefined) credentials = String(init.credentials);
    if (init.mode !== undefined) mode = String(init.mode);
    if (init.cache !== undefined) cache = String(init.cache);
    if (init.referrer !== undefined) referrer = String(init.referrer);
    if (init.referrerPolicy !== undefined)
      referrerPolicy = String(init.referrerPolicy);
    if (init.integrity !== undefined) integrity = String(init.integrity);
    if (init.keepalive !== undefined) keepalive = !!init.keepalive;
    if (init.duplex !== undefined) duplex = String(init.duplex);
    if (init.body !== undefined && init.body !== null) {
      body = extractBody(init.body);
    }
    if ((method === "GET" || method === "HEAD") && body)
      throw new TypeError("Request with GET/HEAD method cannot have body.");
    if (body && body.contentType && !headers.has("content-type"))
      headers.set("content-type", body.contentType);
    requestBrand.set(this, {
      url: url, method: method, headers: headers,
      bodyBytes: body ? body.bytes : null, bodyUsed: false,
      bodyStream: body && body.stream ? body.stream : null,
      signal: signal || makeAbortSignal(), redirect: redirect,
      credentials: credentials, mode: mode, cache: cache,
      referrer: referrer, referrerPolicy: referrerPolicy,
      integrity: integrity, keepalive: keepalive, duplex: duplex,
      stream: null
    });
  }
  var requestProto = {};
  ["url", "method", "headers", "signal", "redirect", "credentials",
   "mode", "cache", "referrer", "referrerPolicy", "integrity",
   "keepalive"].forEach(function (prop) {
    defGetter(requestProto, prop, function () {
      return brand(requestBrand, this, "Request.prototype." + prop)[prop];
    });
  });
  defGetter(requestProto, "bodyUsed", function () {
    return brand(requestBrand, this, "Request.prototype.bodyUsed").bodyUsed;
  });
  defGetter(requestProto, "body", function () {
    var b = brand(requestBrand, this, "Request.prototype.body");
    if (b.bodyStream) return b.bodyStream;
    if (!b.bodyBytes) return null;
    if (!b.stream) {
      var bytes = b.bodyBytes.slice(), sent = false;
      b.stream = new ReadableStream({
        pull: function (controller) {
          if (!sent) {
            sent = true;
            if (bytes.length) controller.enqueue(new Uint8ArrayCtor(bytes));
          }
          controller.close();
        }
      });
    }
    return b.stream;
  });
  defGetter(requestProto, "destination", function () { return ""; });
  defGetter(requestProto, "duplex", function () {
    return brand(requestBrand, this, "Request.prototype.duplex").duplex;
  });
  defGetter(requestProto, "isHistoryNavigation",
    function () { return false; });
  defGetter(requestProto, "isReloadNavigation",
    function () { return false; });
  defMethod(requestProto, "clone", function () {
    var b = brand(requestBrand, this, "Request.prototype.clone");
    if (b.bodyUsed) throw new TypeError("unusable");
    return new Request(this);
  });
  addBodyMethods(requestProto, requestBrand, "Request");
  iface("Request", Request, requestProto);

  var responseBrand = new WeakMap();
  var NULL_BODY_STATUS = [101, 103, 204, 205, 304];
  function Response(body, init) {
    requireNew(this, Response, "Response");
    init = init || {};
    var status = init.status === undefined ? 200 : Number(init.status);
    if (!Number.isInteger(status) || status < 200 || status > 599)
      throw new RangeError('init["status"] must be in the range of 200 to 599, inclusive.');
    var extracted = extractBody(body === undefined ? null : body);
    if (extracted && NULL_BODY_STATUS.indexOf(status) >= 0)
      throw new TypeError("Response constructor: Invalid response status code " + status);
    var headers = new Headers(init.headers);
    if (extracted && extracted.contentType && !headers.has("content-type"))
      headers.set("content-type", extracted.contentType);
    responseBrand.set(this, {
      status: status,
      statusText: init.statusText === undefined ? "" : String(init.statusText),
      headers: headers,
      bodyBytes: extracted ? extracted.bytes : null,
      bodyStream: extracted && extracted.stream ? extracted.stream : null,
      bodyUsed: false, url: "", redirected: false, type: "default",
      stream: null
    });
  }
  var responseProto = {};
  ["status", "statusText", "headers", "url", "redirected", "type"]
    .forEach(function (prop) {
      defGetter(responseProto, prop, function () {
        return brand(responseBrand, this, "Response.prototype." + prop)[prop];
      });
    });
  defGetter(responseProto, "ok", function () {
    var status = brand(responseBrand, this, "Response.prototype.ok").status;
    return status >= 200 && status < 300;
  });
  defGetter(responseProto, "bodyUsed", function () {
    return brand(responseBrand, this, "Response.prototype.bodyUsed").bodyUsed;
  });
  defGetter(responseProto, "body", function () {
    var b = brand(responseBrand, this, "Response.prototype.body");
    if (b.bodyStream) return b.bodyStream;
    if (!b.bodyBytes) return null;
    if (!b.stream) {
      var bytes = b.bodyBytes.slice(), sent = false;
      b.stream = new ReadableStream({
        pull: function (controller) {
          if (!sent) {
            sent = true;
            if (bytes.length) controller.enqueue(new Uint8ArrayCtor(bytes));
          }
          controller.close();
        }
      });
    }
    return b.stream;
  });
  defMethod(responseProto, "clone", function () {
    var b = brand(responseBrand, this, "Response.prototype.clone");
    if (b.bodyUsed) throw new TypeError(
        "Response.clone: Body has already been consumed.");
    var out = new Response(
      b.bodyStream ? b.bodyStream.tee()[0]
        : b.bodyBytes ? bufferFromBytes(b.bodyBytes) : null,
      { status: b.status, statusText: b.statusText, headers: b.headers });
    var ob = responseBrand.get(out);
    ob.url = b.url;
    ob.redirected = b.redirected;
    ob.type = b.type;
    return out;
  });
  addBodyMethods(responseProto, responseBrand, "Response");
  iface("Response", Response, responseProto);
  Response.error = function error() {
    var out = new Response(null, { status: 200 });
    var b = responseBrand.get(out);
    b.status = 0;
    b.type = "error";
    return out;
  };
  Response.redirect = function redirect(url, status) {
    status = status === undefined ? 302 : Number(status);
    if ([301, 302, 303, 307, 308].indexOf(status) < 0)
      throw new RangeError("Invalid redirect status code " + status);
    var out = new Response(null, { status: status });
    responseBrand.get(out).headers.set("location", new URL(String(url)).href);
    return out;
  };
  Response.json = function json(data, init) {
    var text = JSON.stringify(data);
    if (text === undefined)
      throw new TypeError("Response.json: data is not JSON-serializable");
    var out = new Response(text, init);
    var b = responseBrand.get(out);
    var explicit = init && init.headers &&
      new Headers(init.headers).has("content-type");
    if (!explicit) b.headers.set("content-type", "application/json");
    return out;
  };
  function addBodyMethods(proto, brandMap, what) {
    function fastBytes(self) {
      var b = brand(brandMap, self, what + " body");
      if (b.bodyUsed || b.bodyStream) return null;
      b.bodyUsed = true;
      return b.bodyBytes ? b.bodyBytes.slice() : [];
    }
    function takeBytes(self) {
      var b = brand(brandMap, self, what + " body");
      if (b.bodyUsed)
        return Promise.reject(new TypeError("Body is unusable: Body has already been read"));
      b.bodyUsed = true;
      if (b.bodyStream) {
        var reader = b.bodyStream.getReader();
        var chunks = [];
        return (function pump() {
          return reader.read().then(function (result) {
            if (result.done) {
              var all = [];
              chunks.forEach(function (c) {
                all = all.concat(toBytes(c, "body chunk"));
              });
              return all;
            }
            chunks.push(result.value);
            return pump();
          });
        })();
      }
      return Promise.resolve(b.bodyBytes ? b.bodyBytes.slice() : []);
    }
    defMethod(proto, "text", function () {
      var fast = fastBytes(this);
      if (fast) return Promise.resolve(
        utf8Decode(fast, false, false, false).text);
      return takeBytes(this).then(function (bytes) {
        return utf8Decode(bytes, false, false, false).text;
      });
    });
    defMethod(proto, "json", function () {
      return takeBytes(this).then(function (bytes) {
        return JSON.parse(utf8Decode(bytes, false, false, false).text);
      });
    });
    defMethod(proto, "arrayBuffer", function () {
      var fast = fastBytes(this);
      if (fast) return Promise.resolve(bufferFromBytes(fast));
      return takeBytes(this).then(function (bytes) {
        return bufferFromBytes(bytes);
      });
    });
    defMethod(proto, "bytes", function () {
      var fast = fastBytes(this);
      if (fast) return Promise.resolve(new Uint8ArrayCtor(fast));
      return takeBytes(this).then(function (bytes) {
        return new Uint8ArrayCtor(bytes);
      });
    });
    defMethod(proto, "blob", function () {
      var headers = brand(brandMap, this, what + ".blob").headers;
      var type = headers.get("content-type") || "";
      return takeBytes(this).then(function (bytes) {
        return new Blob([bufferFromBytes(bytes)], { type: type });
      });
    });
    defMethod(proto, "formData", function () {
      var headers = brand(brandMap, this, what + ".formData").headers;
      var contentType = headers.get("content-type") || "";
      return takeBytes(this).then(function (bytes) {
        var mime = contentType.split(";")[0].trim().toLowerCase();
        if (mime === "multipart/form-data") {
          var m = /boundary="?([^";]+)"?/.exec(contentType);
          if (!m) throw new TypeError("formData: missing boundary");
          return parseMultipart(bytes, m[1]);
        }
        if (mime === "application/x-www-form-urlencoded") {
          var fd = new FormData();
          var params = new URLSearchParams(
            utf8Decode(bytes, false, false, true).text);
          params.forEach(function (value, name) { fd.append(name, value); });
          return fd;
        }
        throw new TypeError(
          "formData: unsupported content type " + (mime || "(none)"));
      });
    });
  }

  function fetchFn(input) {
    var init = arguments[1];
    var request;
    try {
      request = requestBrand.has(input) && init === undefined
        ? input : new Request(input, init);
    } catch (e) {
      if (e && e.name === "TypeError" &&
          /Invalid URL/.test(e.message)) {
        var inputText = requestBrand.has(input)
          ? requestBrand.get(input).url : String(input);
        var wrapped = new TypeError(
          "Failed to parse URL from " + inputText);
        wrapped.cause = e;
        return Promise.reject(wrapped);
      }
      return Promise.reject(e);
    }
    var rb = requestBrand.get(request);
    var signal = rb.signal;
    if (signal && signal.aborted)
      return Promise.reject(signal.reason);
    var url = parseURL(rb.url);
    if (!url) {
      var parseErr = new TypeError("Invalid URL");
      parseErr.code = "ERR_INVALID_URL";
      parseErr.input = rb.url;
      var fetchErr = new TypeError(
        "Failed to parse URL from " + rb.url);
      fetchErr.cause = parseErr;
      return Promise.reject(fetchErr);
    }
    var scheme = url.protocol.slice(0, -1);
    if (scheme === "data") {
      return Promise.resolve().then(function () {
        var comma = url.pathname.indexOf(",");
        if (comma < 0) throw new TypeError("fetch failed");
        var meta = url.pathname.slice(0, comma);
        var data = url.pathname.slice(comma + 1);
        var isB64 = /;base64$/i.test(meta);
        var type = meta.replace(/;base64$/i, "") || "text/plain;charset=US-ASCII";
        var bytes = isB64
          ? b64ToBytes(data)
          : utf8Encode(pctDecode(data));
        var out = new Response(bufferFromBytes(bytes), { status: 200 });
        var ob = responseBrand.get(out);
        ob.url = rb.url;
        ob.headers.set("content-type", type);
        return out;
      });
    }
    if (scheme === "blob") {
      var blob = objectUrls.get(rb.url);
      if (!blob) return Promise.reject(new TypeError("fetch failed"));
      var bb = blobBrand.get(blob);
      var blobResponse = new Response(bufferFromBytes(bb.bytes),
                                      { status: 200 });
      var bob = responseBrand.get(blobResponse);
      bob.url = rb.url;
      if (bb.type) bob.headers.set("content-type", bb.type);
      return Promise.resolve(blobResponse);
    }
    if (scheme !== "http" && scheme !== "https")
      return Promise.reject(new TypeError(
        "fetch: unsupported scheme '" + scheme + ":'"));
    if (rb.bodyStream && !rb.bodyBytes) {
      var streamReader = rb.bodyStream.getReader();
      var streamChunks = [];
      return (function pump() {
        return streamReader.read().then(function (result) {
          if (result.done) {
            var all = [];
            streamChunks.forEach(function (c) {
              all = all.concat(toBytes(c, "body chunk"));
            });
            rb.bodyBytes = all;
            rb.bodyStream = null;
            return fetchFn(request);
          }
          streamChunks.push(result.value);
          return pump();
        });
      })();
    }
    var headerPairs = [];
    headersBrand.get(rb.headers).list.forEach(function (p) {
      headerPairs.push([p[0], p[1]]);
    });
    var metaJson = JSON.stringify({
      url: rb.url, method: rb.method, headers: headerPairs
    });
    var redirectMode = rb.redirect === "manual" ? 1 :
      rb.redirect === "error" ? 2 : 0;
    var id = host(9003, redirectMode,
      bytesToB64(utf8Encode(metaJson)),
      bytesToB64(rb.bodyBytes || []));
    if (id < 0) return Promise.reject(new TypeError("fetch failed"));
    return new Promise(function (resolve, reject) {
      var settled = false;
      function onAbort() {
        if (settled) return;
        settled = true;
        host(9005, id);
        fetchPending.delete(id);
        reject(signal.reason);
      }
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
      fetchPending.set(id, {
        settle: function (result) {
          if (settled) return;
          settled = true;
          if (signal) signal.removeEventListener("abort", onAbort);
          if (result.error !== undefined) {
            if (signal && signal.aborted) reject(signal.reason);
            else {
              var failed = new TypeError("fetch failed");
              failed.cause = new Error(
                typeof result.error === "string" && result.error
                  ? result.error : "fetch failed");
              reject(failed);
            }
            return;
          }
          if (rb.redirect === "error" &&
              result.status >= 300 && result.status < 400) {
            reject(new TypeError("fetch failed"));
            return;
          }
          var headers = new Headers();
          (result.headers || []).forEach(function (pair) {
            // append preserves set-cookie splitting
            try { headers.append(pair[0], pair[1]); } catch (e) {}
          });
          var bodyBytes = b64ToBytes(result.body || "");
          var hasBody = NULL_BODY_STATUS.indexOf(result.status) < 0 &&
            rb.method !== "HEAD";
          var out = new Response(null, {
            status: Math.max(200, Math.min(599, result.status || 200)),
            statusText: result.statusText || "",
            headers: headers
          });
          var ob = responseBrand.get(out);
          ob.status = result.status;
          ob.bodyBytes = hasBody ? bodyBytes : null;
          ob.url = result.url || rb.url;
          ob.redirected = ob.url !== rb.url;
          resolve(out);
        }
      });
    });
  }

  // ---- Web Crypto ----
  // SHA-1/256/384/512 in JS (constants computed from prime
  // roots); randomness from the host (getrandom). Other
  // SubtleCrypto operations are honest NotSupportedError
  // stubs in RT1 -- digest is the WinterTC-core ask.

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0xfc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x6ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  var SHA256_H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  var SHA512_K = [
    0x428a2f98d728ae22n, 0x7137449123ef65cdn, 0xb5c0fbcfec4d3b2fn, 0xe9b5dba58189dbbcn,
    0x3956c25bf348b538n, 0x59f111f1b605d019n, 0x923f82a4af194f9bn, 0xab1c5ed5da6d8118n,
    0xd807aa98a3030242n, 0x12835b0145706fben, 0x243185be4ee4b28cn, 0x550c7dc3d5ffb4e2n,
    0x72be5d74f27b896fn, 0x80deb1fe3b1696b1n, 0x9bdc06a725c71235n, 0xc19bf174cf692694n,
    0xe49b69c19ef14ad2n, 0xefbe4786384f25e3n, 0xfc19dc68b8cd5b5n, 0x240ca1cc77ac9c65n,
    0x2de92c6f592b0275n, 0x4a7484aa6ea6e483n, 0x5cb0a9dcbd41fbd4n, 0x76f988da831153b5n,
    0x983e5152ee66dfabn, 0xa831c66d2db43210n, 0xb00327c898fb213fn, 0xbf597fc7beef0ee4n,
    0xc6e00bf33da88fc2n, 0xd5a79147930aa725n, 0x6ca6351e003826fn, 0x142929670a0e6e70n,
    0x27b70a8546d22ffcn, 0x2e1b21385c26c926n, 0x4d2c6dfc5ac42aedn, 0x53380d139d95b3dfn,
    0x650a73548baf63den, 0x766a0abb3c77b2a8n, 0x81c2c92e47edaee6n, 0x92722c851482353bn,
    0xa2bfe8a14cf10364n, 0xa81a664bbc423001n, 0xc24b8b70d0f89791n, 0xc76c51a30654be30n,
    0xd192e819d6ef5218n, 0xd69906245565a910n, 0xf40e35855771202an, 0x106aa07032bbd1b8n,
    0x19a4c116b8d2d0c8n, 0x1e376c085141ab53n, 0x2748774cdf8eeb99n, 0x34b0bcb5e19b48a8n,
    0x391c0cb3c5c95a63n, 0x4ed8aa4ae3418acbn, 0x5b9cca4f7763e373n, 0x682e6ff3d6b2b8a3n,
    0x748f82ee5defb2fcn, 0x78a5636f43172f60n, 0x84c87814a1f0ab72n, 0x8cc702081a6439ecn,
    0x90befffa23631e28n, 0xa4506cebde82bde9n, 0xbef9a3f7b2c67915n, 0xc67178f2e372532bn,
    0xca273eceea26619cn, 0xd186b8c721c0c207n, 0xeada7dd6cde0eb1en, 0xf57d4f7fee6ed178n,
    0x6f067aa72176fban, 0xa637dc5a2c898a6n, 0x113f9804bef90daen, 0x1b710b35131c471bn,
    0x28db77f523047d84n, 0x32caab7b40c72493n, 0x3c9ebe0a15c9bebcn, 0x431d67c49c100d4cn,
    0x4cc5d4becb3e42b6n, 0x597f299cfc657e2an, 0x5fcb6fab3ad6faecn, 0x6c44198c4a475817n
  ];
  var SHA512_H = [
    0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
    0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n
  ];
  var SHA384_H = [
    0xcbbb9d5dc1059ed8n, 0x629a292a367cd507n, 0x9159015a3070dd17n, 0x152fecd8f70e5939n,
    0x67332667ffc00b31n, 0x8eb44a8768581511n, 0xdb0c2e0d64f98fa7n, 0x47b5481dbefa4fa4n
  ];
  function shaPad(bytes, blockSize, lengthBytes) {
    var bitLen = bytes.length * 8;
    var out = bytes.slice();
    out.push(0x80);
    while ((out.length + lengthBytes) % blockSize !== 0) out.push(0);
    // 64-bit (or 128-bit with zero high half) big-endian length
    for (var i = lengthBytes - 1; i >= 0; i--) {
      var shift = i * 8;
      out.push(shift >= 53 ? 0 : Math.floor(bitLen / Math.pow(2, shift)) & 255);
    }
    return out;
  }
  function rotr32(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha1(bytes) {
    var h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    var data = shaPad(bytes, 64, 8);
    var w = new Array(80);
    for (var block = 0; block < data.length; block += 64) {
      var i;
      for (i = 0; i < 16; i++) {
        var o = block + i * 4;
        w[i] = (data[o] << 24) | (data[o + 1] << 16) |
          (data[o + 2] << 8) | data[o + 3];
      }
      for (i = 16; i < 80; i++) {
        var x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
        w[i] = (x << 1) | (x >>> 31);
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
      for (i = 0; i < 80; i++) {
        var f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        var tmp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
        e = d; d = c;
        c = (b << 30) | (b >>> 2);
        b = a; a = tmp;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0;
    }
    return wordsToBytes(h, 4);
  }
  function wordsToBytes(words, size) {
    var out = [];
    words.forEach(function (word) {
      for (var i = size - 1; i >= 0; i--)
        out.push((word >>> (i * 8)) & 255);
    });
    return out;
  }
  function sha256(bytes, initial, outWords) {
    var h = (initial || SHA256_H).slice();
    var data = shaPad(bytes, 64, 8);
    var w = new Array(64);
    for (var block = 0; block < data.length; block += 64) {
      var i;
      for (i = 0; i < 16; i++) {
        var o = block + i * 4;
        w[i] = (data[o] << 24) | (data[o + 1] << 16) |
          (data[o + 2] << 8) | data[o + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^
          (w[i - 15] >>> 3);
        var s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^
          (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3],
          e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + SHA256_K[i] + w[i]) | 0;
        var S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    return wordsToBytes(outWords ? h.slice(0, outWords) : h, 4);
  }
  var MASK64 = (1n << 64n) - 1n;
  function rotr64(x, n) {
    var bn = BigInt(n);
    return ((x >> bn) | (x << (64n - bn))) & MASK64;
  }
  function sha512Family(bytes, initial, outWords) {
    var h = initial.slice();
    var data = shaPad(bytes, 128, 16);
    var w = new Array(80);
    for (var block = 0; block < data.length; block += 128) {
      var i;
      for (i = 0; i < 16; i++) {
        var v = 0n;
        for (var j = 0; j < 8; j++)
          v = (v << 8n) | BigInt(data[block + i * 8 + j]);
        w[i] = v;
      }
      for (i = 16; i < 80; i++) {
        var s0 = rotr64(w[i - 15], 1) ^ rotr64(w[i - 15], 8) ^
          (w[i - 15] >> 7n);
        var s1 = rotr64(w[i - 2], 19) ^ rotr64(w[i - 2], 61) ^
          (w[i - 2] >> 6n);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & MASK64;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3],
          e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 80; i++) {
        var S1 = rotr64(e, 14) ^ rotr64(e, 18) ^ rotr64(e, 41);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + SHA512_K[i] + w[i]) & MASK64;
        var S0 = rotr64(a, 28) ^ rotr64(a, 34) ^ rotr64(a, 39);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) & MASK64;
        hh = g; g = f; f = e; e = (d + t1) & MASK64;
        d = c; c = b; b = a; a = (t1 + t2) & MASK64;
      }
      h[0] = (h[0] + a) & MASK64; h[1] = (h[1] + b) & MASK64;
      h[2] = (h[2] + c) & MASK64; h[3] = (h[3] + d) & MASK64;
      h[4] = (h[4] + e) & MASK64; h[5] = (h[5] + f) & MASK64;
      h[6] = (h[6] + g) & MASK64; h[7] = (h[7] + hh) & MASK64;
    }
    var out = [];
    for (var wi = 0; wi < outWords; wi++) {
      for (var bi = 7; bi >= 0; bi--)
        out.push(Number((h[wi] >> BigInt(bi * 8)) & 255n));
    }
    return out;
  }
  function CryptoKey() {
    throw new TypeError("CryptoKey: illegal constructor");
  }
  var cryptoKeyProto = {};
  ["type", "extractable", "algorithm", "usages"].forEach(function (p) {
    defGetter(cryptoKeyProto, p, function () {
      var b = cryptoKeyBrand.get(this);
      if (!b) throw new TypeError(
        "CryptoKey.prototype." + p + ": illegal invocation");
      if (p === "algorithm") return Object.assign({}, b.algorithm,
        b.algorithm.hash ? { hash: Object.assign({}, b.algorithm.hash) } : {});
      if (p === "usages") return b.usages.slice();
      return b[p];
    });
  });
  iface("CryptoKey", CryptoKey, cryptoKeyProto);

  // ---- SubtleCrypto symmetric operations (round 142) ----
  // HMAC, AES-GCM/CBC/CTR/KW, PBKDF2, HKDF in JS over the
  // SHA family above. Asymmetric algorithms (RSA/ECDSA/ECDH/
  // Ed25519/X25519) remain honest NotSupportedError.
  var cryptoKeyBrand = new WeakMap();
  function makeCryptoKey(type, extractable, algorithm, usages, bytes) {
    var key = Object.create(cryptoKeyProto);
    cryptoKeyBrand.set(key, {
      type: type, extractable: !!extractable,
      algorithm: algorithm, usages: usages.slice(), bytes: bytes.slice()
    });
    return key;
  }
  function subtleError(message, name) {
    return new DOMException(message, name || "NotSupportedError");
  }
  function hashBytes(name, bytes) {
    name = String(name).toUpperCase();
    if (name === "SHA-1") return sha1(bytes);
    if (name === "SHA-256") return sha256(bytes);
    if (name === "SHA-384") return sha512Family(bytes, SHA384_H, 6);
    if (name === "SHA-512") return sha512Family(bytes, SHA512_H, 8);
    throw subtleError("Unrecognized algorithm name");
  }
  function hashBlockSize(name) {
    return String(name).toUpperCase() === "SHA-384" ||
      String(name).toUpperCase() === "SHA-512" ? 128 : 64;
  }
  function hmacSubtle(hashName, keyBytes, dataBytes) {
    var block = hashBlockSize(hashName);
    var key = keyBytes.slice();
    if (key.length > block) key = hashBytes(hashName, key);
    var ipad = [], opad = [];
    for (var i = 0; i < block; i++) {
      var kb = i < key.length ? key[i] : 0;
      ipad.push(kb ^ 0x36); opad.push(kb ^ 0x5c);
    }
    return hashBytes(hashName,
      opad.concat(hashBytes(hashName, ipad.concat(dataBytes))));
  }
  function pbkdf2Subtle(password, salt, iterations, hashName, keyLen) {
    var out = [], blockIndex = 1;
    while (out.length < keyLen) {
      var block = salt.concat([
        (blockIndex >>> 24) & 255, (blockIndex >>> 16) & 255,
        (blockIndex >>> 8) & 255, blockIndex & 255]);
      var u = hmacSubtle(hashName, password, block);
      var t = u.slice();
      for (var i = 1; i < iterations; i++) {
        u = hmacSubtle(hashName, password, u);
        for (var j = 0; j < t.length; j++) t[j] ^= u[j];
      }
      out = out.concat(t);
      blockIndex++;
    }
    return out.slice(0, keyLen);
  }
  function hkdfSubtle(hashName, ikm, salt, info, keyLen) {
    var hashLen = hashBytes(hashName, []).length;
    if (!salt.length) salt = new Array(hashLen).fill(0);
    var prk = hmacSubtle(hashName, salt, ikm);
    var out = [], t = [], counter = 1;
    while (out.length < keyLen) {
      t = hmacSubtle(hashName, prk, t.concat(info, [counter]));
      out = out.concat(t);
      counter++;
    }
    return out.slice(0, keyLen);
  }
  // AES (FIPS-197): S-box generated from GF(2^8) inverse.
  var AES_SBOX = null, AES_INV_SBOX = null;
  function aesInitTables() {
    if (AES_SBOX) return;
    AES_SBOX = new Array(256); AES_INV_SBOX = new Array(256);
    function gfMul(a, b) {
      var r = 0;
      while (b) {
        if (b & 1) r ^= a;
        a = ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 255;
        b >>= 1;
      }
      return r;
    }
    for (var i = 0; i < 256; i++) {
      var inv = 0;
      if (i !== 0) {
        inv = 1;
        for (var e = 0; e < 254; e++) inv = gfMul(inv, i);
      }
      var s = inv ^ ((inv << 1) | (inv >>> 7)) ^
        ((inv << 2) | (inv >>> 6)) ^ ((inv << 3) | (inv >>> 5)) ^
        ((inv << 4) | (inv >>> 4)) ^ 0x63;
      s &= 255;
      AES_SBOX[i] = s;
      AES_INV_SBOX[s] = i;
    }
    AES_SBOX.gfMul = gfMul;
  }
  function aesExpandKey(key) {
    aesInitTables();
    var Nk = key.length / 4, Nr = Nk + 6;
    var w = key.slice();
    var rcon = 1;
    for (var i = Nk; i < 4 * (Nr + 1); i++) {
      var temp = w.slice((i - 1) * 4, i * 4);
      if (i % Nk === 0) {
        temp = [AES_SBOX[temp[1]] ^ rcon, AES_SBOX[temp[2]],
                AES_SBOX[temp[3]], AES_SBOX[temp[0]]];
        rcon = AES_SBOX.gfMul(rcon, 2);
      } else if (Nk > 6 && i % Nk === 4) {
        temp = temp.map(function (b) { return AES_SBOX[b]; });
      }
      for (var j = 0; j < 4; j++)
        w.push(w[(i - Nk) * 4 + j] ^ temp[j]);
    }
    return { w: w, Nr: Nr };
  }
  function aesCryptBlock(key, block, decrypt) {
    var expanded = aesExpandKey(key);
    var w = expanded.w, Nr = expanded.Nr;
    var gfMul = AES_SBOX.gfMul;
    var state = block.slice();
    function addRound(round) {
      for (var i = 0; i < 16; i++) state[i] ^= w[round * 16 + i];
    }
    function subBytes(inv) {
      var table = inv ? AES_INV_SBOX : AES_SBOX;
      for (var i = 0; i < 16; i++) state[i] = table[state[i]];
    }
    function shiftRows(inv) {
      var out = new Array(16);
      for (var r = 0; r < 4; r++)
        for (var c = 0; c < 4; c++) {
          var src = inv ? (c - r + 4) % 4 : (c + r) % 4;
          out[c * 4 + r] = state[src * 4 + r];
        }
      state = out;
    }
    function mixColumns(inv) {
      for (var c = 0; c < 4; c++) {
        var a = state.slice(c * 4, c * 4 + 4);
        if (!inv) {
          state[c * 4] = gfMul(a[0], 2) ^ gfMul(a[1], 3) ^ a[2] ^ a[3];
          state[c * 4 + 1] = a[0] ^ gfMul(a[1], 2) ^ gfMul(a[2], 3) ^ a[3];
          state[c * 4 + 2] = a[0] ^ a[1] ^ gfMul(a[2], 2) ^ gfMul(a[3], 3);
          state[c * 4 + 3] = gfMul(a[0], 3) ^ a[1] ^ a[2] ^ gfMul(a[3], 2);
        } else {
          state[c * 4] = gfMul(a[0], 14) ^ gfMul(a[1], 11) ^
            gfMul(a[2], 13) ^ gfMul(a[3], 9);
          state[c * 4 + 1] = gfMul(a[0], 9) ^ gfMul(a[1], 14) ^
            gfMul(a[2], 11) ^ gfMul(a[3], 13);
          state[c * 4 + 2] = gfMul(a[0], 13) ^ gfMul(a[1], 9) ^
            gfMul(a[2], 14) ^ gfMul(a[3], 11);
          state[c * 4 + 3] = gfMul(a[0], 11) ^ gfMul(a[1], 13) ^
            gfMul(a[2], 9) ^ gfMul(a[3], 14);
        }
      }
    }
    if (!decrypt) {
      addRound(0);
      for (var round = 1; round < Nr; round++) {
        subBytes(false); shiftRows(false); mixColumns(false);
        addRound(round);
      }
      subBytes(false); shiftRows(false); addRound(Nr);
    } else {
      addRound(Nr);
      for (var r2 = Nr - 1; r2 >= 1; r2--) {
        shiftRows(true); subBytes(true); addRound(r2);
        mixColumns(true);
      }
      shiftRows(true); subBytes(true); addRound(0);
    }
    return state;
  }
  function aesCtrCrypt(key, counter, lengthBits, data) {
    var out = [];
    var ctr = counter.slice();
    while (ctr.length < 16) ctr.push(0);
    ctr = ctr.slice(0, 16);
    for (var offset = 0; offset < data.length; offset += 16) {
      var keystream = aesCryptBlock(key, ctr, false);
      for (var i = 0; i < 16 && offset + i < data.length; i++)
        out.push(data[offset + i] ^ keystream[i]);
      // increment the rightmost lengthBits as a big-endian counter
      var carry = 1;
      var bitsLeft = lengthBits;
      for (var pos = 15; pos >= 0 && carry && bitsLeft > 0; pos--) {
        var take = Math.min(8, bitsLeft);
        var mask = (1 << take) - 1;
        var value = (ctr[pos] & mask) + carry;
        ctr[pos] = (ctr[pos] & ~mask) | (value & mask);
        carry = value > mask ? 1 : 0;
        bitsLeft -= take;
      }
    }
    return out;
  }
  function aesCbcCrypt(key, iv, data, decrypt) {
    var out = [], previous = iv.slice(0, 16);
    if (!decrypt) {
      var padded = data.slice();
      var pad = 16 - (padded.length % 16);
      for (var i = 0; i < pad; i++) padded.push(pad);
      for (var offset = 0; offset < padded.length; offset += 16) {
        var block = [];
        for (var j = 0; j < 16; j++)
          block.push(padded[offset + j] ^ previous[j]);
        previous = aesCryptBlock(key, block, false);
        out = out.concat(previous);
      }
      return out;
    }
    if (data.length % 16 !== 0 || data.length === 0)
      throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    for (var o2 = 0; o2 < data.length; o2 += 16) {
      var cipherBlock = data.slice(o2, o2 + 16);
      var plain = aesCryptBlock(key, cipherBlock, true);
      for (var k = 0; k < 16; k++) out.push(plain[k] ^ previous[k]);
      previous = cipherBlock;
    }
    var padLen = out[out.length - 1];
    if (padLen < 1 || padLen > 16)
      throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    for (var p = 0; p < padLen; p++)
      if (out[out.length - 1 - p] !== padLen)
        throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    return out.slice(0, out.length - padLen);
  }
  function ghash(h, data) {
    // GHASH over GF(2^128), BigInt polynomial arithmetic.
    function toBig(bytes) {
      var v = 0n;
      for (var i = 0; i < 16; i++) v = (v << 8n) | BigInt(bytes[i] || 0);
      return v;
    }
    function mul(x, y) {
      var z = 0n, v = y;
      for (var i = 0; i < 128; i++) {
        if ((x >> BigInt(127 - i)) & 1n) z ^= v;
        if (v & 1n) v = (v >> 1n) ^ 0xe1000000000000000000000000000000n;
        else v >>= 1n;
      }
      return z;
    }
    var hBig = toBig(h), y = 0n;
    for (var offset = 0; offset < data.length; offset += 16) {
      var block = data.slice(offset, offset + 16);
      while (block.length < 16) block.push(0);
      y = mul(y ^ toBig(block), hBig);
    }
    var out = [];
    for (var i2 = 15; i2 >= 0; i2--)
      out.push(Number((y >> BigInt(i2 * 8)) & 255n));
    return out;
  }
  function aesGcmCrypt(key, iv, additionalData, tagLengthBits, data, decrypt) {
    var tagBytes = (tagLengthBits || 128) / 8;
    var h = aesCryptBlock(key, new Array(16).fill(0), false);
    var j0;
    if (iv.length === 12) {
      j0 = iv.concat([0, 0, 0, 1]);
    } else {
      var lenBlock = [];
      var ivBits = iv.length * 8;
      for (var i = 0; i < 8; i++) lenBlock.push(0);
      for (var j = 7; j >= 0; j--)
        lenBlock.push(Math.floor(ivBits / Math.pow(2, j * 8)) & 255);
      var paddedIv = iv.slice();
      while (paddedIv.length % 16) paddedIv.push(0);
      j0 = ghash(h, paddedIv.concat(lenBlock));
    }
    function inc32(block) {
      var out = block.slice();
      var value = ((out[12] << 24) | (out[13] << 16) |
        (out[14] << 8) | out[15]) >>> 0;
      value = (value + 1) >>> 0;
      out[12] = (value >>> 24) & 255; out[13] = (value >>> 16) & 255;
      out[14] = (value >>> 8) & 255; out[15] = value & 255;
      return out;
    }
    var cipherData = decrypt ? data.slice(0, data.length - tagBytes) : data;
    if (decrypt && data.length < tagBytes)
      throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    var out = [];
    var counter = inc32(j0);
    for (var offset = 0; offset < cipherData.length; offset += 16) {
      var keystream = aesCryptBlock(key, counter, false);
      for (var k = 0; k < 16 && offset + k < cipherData.length; k++)
        out.push(cipherData[offset + k] ^ keystream[k]);
      counter = inc32(counter);
    }
    var aad = additionalData || [];
    var cipherForTag = decrypt ? cipherData : out;
    var ghashData = [];
    var paddedAad = aad.slice();
    while (paddedAad.length % 16) paddedAad.push(0);
    var paddedCipher = cipherForTag.slice();
    while (paddedCipher.length % 16) paddedCipher.push(0);
    ghashData = paddedAad.concat(paddedCipher);
    var aadBits = aad.length * 8, cipherBits = cipherForTag.length * 8;
    for (var b = 7; b >= 0; b--)
      ghashData.push(Math.floor(aadBits / Math.pow(2, b * 8)) & 255);
    for (var b2 = 7; b2 >= 0; b2--)
      ghashData.push(Math.floor(cipherBits / Math.pow(2, b2 * 8)) & 255);
    var s = ghash(h, ghashData);
    var tagMask = aesCryptBlock(key, j0, false);
    var tag = [];
    for (var t = 0; t < tagBytes; t++) tag.push(s[t] ^ tagMask[t]);
    if (decrypt) {
      var given = data.slice(data.length - tagBytes);
      var diff = 0;
      for (var v = 0; v < tagBytes; v++) diff |= given[v] ^ tag[v];
      if (diff !== 0)
        throw subtleError("The operation failed for an operation-specific reason", "OperationError");
      return out;
    }
    return out.concat(tag);
  }
  function aesKwWrap(key, data, unwrap) {
    // RFC 3394 AES Key Wrap.
    if (!unwrap) {
      if (data.length < 16 || data.length % 8 !== 0)
        throw subtleError("The operation failed for an operation-specific reason", "OperationError");
      var n = data.length / 8;
      var a = [0xa6, 0xa6, 0xa6, 0xa6, 0xa6, 0xa6, 0xa6, 0xa6];
      var r = [];
      for (var i = 0; i < n; i++) r.push(data.slice(i * 8, i * 8 + 8));
      for (var j = 0; j <= 5; j++) {
        for (var i2 = 1; i2 <= n; i2++) {
          var b = aesCryptBlock(key, a.concat(r[i2 - 1]), false);
          var t = n * j + i2;
          a = b.slice(0, 8);
          for (var k = 7; k >= 0 && t > 0; k--) {
            a[k] ^= t & 255;
            t = Math.floor(t / 256);
          }
          r[i2 - 1] = b.slice(8, 16);
        }
      }
      var out = a.slice();
      r.forEach(function (part) { out = out.concat(part); });
      return out;
    }
    if (data.length < 24 || data.length % 8 !== 0)
      throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    var n2 = data.length / 8 - 1;
    var a2 = data.slice(0, 8);
    var r2 = [];
    for (var i3 = 0; i3 < n2; i3++)
      r2.push(data.slice(8 + i3 * 8, 16 + i3 * 8));
    for (var j2 = 5; j2 >= 0; j2--) {
      for (var i4 = n2; i4 >= 1; i4--) {
        var t2 = n2 * j2 + i4;
        var aIn = a2.slice();
        for (var k2 = 7; k2 >= 0 && t2 > 0; k2--) {
          aIn[k2] ^= t2 & 255;
          t2 = Math.floor(t2 / 256);
        }
        var b2 = aesCryptBlock(key, aIn.concat(r2[i4 - 1]), true);
        a2 = b2.slice(0, 8);
        r2[i4 - 1] = b2.slice(8, 16);
      }
    }
    for (var v = 0; v < 8; v++)
      if (a2[v] !== 0xa6)
        throw subtleError("The operation failed for an operation-specific reason", "OperationError");
    var out2 = [];
    r2.forEach(function (part) { out2 = out2.concat(part); });
    return out2;
  }
  var SUBTLE_USAGES = {
    "HMAC": ["sign", "verify"],
    "AES-GCM": ["encrypt", "decrypt", "wrapKey", "unwrapKey"],
    "AES-CBC": ["encrypt", "decrypt", "wrapKey", "unwrapKey"],
    "AES-CTR": ["encrypt", "decrypt", "wrapKey", "unwrapKey"],
    "AES-KW": ["wrapKey", "unwrapKey"],
    "PBKDF2": ["deriveKey", "deriveBits"],
    "HKDF": ["deriveKey", "deriveBits"]
  };
  function subtleAlgName(algorithm) {
    var name = normalizeAlgorithm(algorithm).name;
    var upper = String(name).toUpperCase();
    var known = ["HMAC", "AES-GCM", "AES-CBC", "AES-CTR", "AES-KW",
      "PBKDF2", "HKDF", "SHA-1", "SHA-256", "SHA-384", "SHA-512"];
    return known.indexOf(upper) >= 0 ? upper : name;
  }
  function checkUsages(algName, usages) {
    var allowed = SUBTLE_USAGES[algName];
    if (!allowed) throw subtleError("Unrecognized algorithm name");
    if (!Array.isArray(usages) || usages.length === 0) {
      var err = new SyntaxError("Usages cannot be empty when creating a key.");
      throw err;
    }
    usages.forEach(function (usage) {
      if (allowed.indexOf(usage) < 0) {
        var e = new SyntaxError(
          "Unsupported key usage for " + algName + " key");
        throw e;
      }
    });
    return usages.slice();
  }
  function keyAlgorithmFor(algName, algorithm, byteLength) {
    if (algName === "HMAC") {
      var hash = normalizeAlgorithm(
        algorithm.hash || "SHA-256").name.toUpperCase();
      return { name: "HMAC",
               length: algorithm.length !== undefined
                 ? Number(algorithm.length) : byteLength * 8,
               hash: { name: hash } };
    }
    if (algName.indexOf("AES-") === 0)
      return { name: algName, length: byteLength * 8 };
    return { name: algName };
  }
  function randomBytesSubtle(n) {
    return b64ToBytes(hostRandomB64(n) || "");
  }
  function subtlePromise(fn) {
    return Promise.resolve().then(fn);
  }
  function requireKeyUsage(key, usage) {
    var b = cryptoKeyBrand.get(key);
    if (!b) throw new TypeError("key: not a CryptoKey");
    if (b.usages.indexOf(usage) < 0)
      throw subtleError("key does not support the '" + usage + "' operation",
                        "InvalidAccessError");
    return b;
  }
  function aesEncryptDecrypt(algName, algorithm, keyBytes, data, decrypt) {
    if (algName === "AES-GCM") {
      if (!algorithm.iv) throw new TypeError("iv: required");
      return aesGcmCrypt(keyBytes, toBytes(algorithm.iv, "iv"),
        algorithm.additionalData
          ? toBytes(algorithm.additionalData, "additionalData") : [],
        algorithm.tagLength || 128, data, decrypt);
    }
    if (algName === "AES-CBC") {
      if (!algorithm.iv) throw new TypeError("iv: required");
      return aesCbcCrypt(keyBytes, toBytes(algorithm.iv, "iv"),
        data, decrypt);
    }
    if (algName === "AES-CTR") {
      if (!algorithm.counter) throw new TypeError("counter: required");
      return aesCtrCrypt(keyBytes,
        toBytes(algorithm.counter, "counter"),
        algorithm.length || 128, data);
    }
    throw subtleError("Unrecognized algorithm name");
  }
  function deriveBitsSubtle(algorithm, baseKey, lengthBits) {
    var algName = subtleAlgName(algorithm);
    var b = cryptoKeyBrand.get(baseKey);
    if (!b) throw new TypeError("baseKey: not a CryptoKey");
    if (lengthBits === null || lengthBits === undefined ||
        Number(lengthBits) % 8 !== 0)
      throw subtleError("length must be a multiple of 8", "OperationError");
    var keyLen = Number(lengthBits) / 8;
    if (algName === "PBKDF2") {
      var hash = normalizeAlgorithm(algorithm.hash || "SHA-256")
        .name.toUpperCase();
      return pbkdf2Subtle(b.bytes,
        algorithm.salt ? toBytes(algorithm.salt, "salt") : [],
        Number(algorithm.iterations) || 1, hash, keyLen);
    }
    if (algName === "HKDF") {
      var hash2 = normalizeAlgorithm(algorithm.hash || "SHA-256")
        .name.toUpperCase();
      return hkdfSubtle(hash2, b.bytes,
        algorithm.salt ? toBytes(algorithm.salt, "salt") : [],
        algorithm.info ? toBytes(algorithm.info, "info") : [], keyLen);
    }
    throw subtleError("Unrecognized algorithm name");
  }
  function b64UrlEncode(bytes) {
    return bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_")
      .replace(/=+$/, "");
  }
  function b64UrlDecode(text) {
    var b64 = String(text).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    return b64ToBytes(b64);
  }
  function jwkAlgName(algName, byteLength, hashName) {
    if (algName === "HMAC") {
      return { "SHA-1": "HS1", "SHA-256": "HS256",
               "SHA-384": "HS384", "SHA-512": "HS512" }[hashName] || "HS256";
    }
    var bits = byteLength * 8;
    if (algName === "AES-GCM") return "A" + bits + "GCM";
    if (algName === "AES-CBC") return "A" + bits + "CBC";
    if (algName === "AES-CTR") return "A" + bits + "CTR";
    if (algName === "AES-KW") return "A" + bits + "KW";
    return undefined;
  }
  var subtleBrand = new WeakMap();
  function SubtleCrypto() {
    throw new TypeError("SubtleCrypto: illegal constructor");
  }
  var subtleProto = {};
  function normalizeAlgorithm(algorithm) {
    if (typeof algorithm === "string") return { name: algorithm };
    if (algorithm && typeof algorithm.name === "string") return algorithm;
    throw new TypeError("algorithm: not a valid AlgorithmIdentifier");
  }
  defMethod(subtleProto, "digest", function (algorithm, data) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.digest");
    var name;
    var bytes;
    try {
      name = normalizeAlgorithm(algorithm).name.toUpperCase();
      bytes = toBytes(data, "digest data");
    } catch (e) {
      return Promise.reject(e);
    }
    var out = null;
    if (name === "SHA-1") out = sha1(bytes);
    else if (name === "SHA-256") out = sha256(bytes);
    else if (name === "SHA-384") out = sha512Family(bytes, SHA384_H, 6);
    else if (name === "SHA-512") out = sha512Family(bytes, SHA512_H, 8);
    if (!out)
      return Promise.reject(new DOMException(
        "Unrecognized algorithm name", "NotSupportedError"));
    var result = bufferFromBytes(out);
    return new Promise(function (resolve) {
      // Node digest completes on a later task, after
      // microtasks and nextTick callbacks queued meanwhile
      if (typeof immediates !== "undefined" && immediates) {
        // Node digest (threadpool) completes before the check
        // phase, so it jumps ahead of queued setImmediate
        immediates.unshift({
          id: 0, callback: function () { resolve(result); },
          args: [], refd: true, cleared: false, obj: null
        });
      } else queueTask(function () { resolve(result); });
    });
  });

  defMethod(subtleProto, "generateKey", function (algorithm, extractable, usages) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.generateKey");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      var checked = checkUsages(algName, usages);
      var byteLength;
      if (algName === "HMAC") {
        var hash = normalizeAlgorithm(algorithm.hash || "SHA-256")
          .name.toUpperCase();
        hashBytes(hash, []);
        byteLength = algorithm.length !== undefined
          ? Math.ceil(Number(algorithm.length) / 8)
          : hashBlockSize(hash);
      } else if (algName.indexOf("AES-") === 0) {
        var bits = Number(algorithm.length || 256);
        if ([128, 192, 256].indexOf(bits) < 0)
          throw subtleError("Invalid key length", "OperationError");
        byteLength = bits / 8;
      } else {
        throw subtleError("Unrecognized algorithm name");
      }
      var bytes = randomBytesSubtle(byteLength);
      return makeCryptoKey("secret", extractable,
        keyAlgorithmFor(algName, algorithm, byteLength), checked, bytes);
    });
  });
  defMethod(subtleProto, "importKey", function (format, keyData, algorithm, extractable, usages) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.importKey");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      var checked = checkUsages(algName, usages);
      var bytes;
      if (format === "raw") {
        bytes = toBytes(keyData, "keyData");
      } else if (format === "jwk") {
        if (!keyData || keyData.kty !== "oct" || typeof keyData.k !== "string")
          throw new TypeError("keyData: invalid JWK");
        bytes = b64UrlDecode(keyData.k);
      } else {
        throw subtleError("Unsupported key format: " + format);
      }
      if (algName.indexOf("AES-") === 0 &&
          [16, 24, 32].indexOf(bytes.length) < 0)
        throw subtleError("Invalid key length", "OperationError");
      if (algName === "HMAC")
        hashBytes(normalizeAlgorithm(algorithm.hash || "SHA-256")
          .name.toUpperCase(), []);
      return makeCryptoKey("secret", extractable,
        keyAlgorithmFor(algName, algorithm, bytes.length), checked, bytes);
    });
  });
  defMethod(subtleProto, "exportKey", function (format, key) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.exportKey");
    return subtlePromise(function () {
      var b = cryptoKeyBrand.get(key);
      if (!b) throw new TypeError("key: not a CryptoKey");
      if (!b.extractable)
        throw subtleError("key is not extractable", "InvalidAccessError");
      if (format === "raw") return bufferFromBytes(b.bytes);
      if (format === "jwk") {
        var jwk = {
          key_ops: b.usages.slice(), ext: true,
          kty: "oct", k: b64UrlEncode(b.bytes)
        };
        var alg = jwkAlgName(b.algorithm.name, b.bytes.length,
          b.algorithm.hash && b.algorithm.hash.name);
        if (alg) jwk.alg = alg;
        // Node order: key_ops, ext, alg, kty, k
        return { key_ops: jwk.key_ops, ext: true, alg: jwk.alg,
                 kty: "oct", k: jwk.k };
      }
      throw subtleError("Unsupported key format: " + format);
    });
  });
  defMethod(subtleProto, "sign", function (algorithm, key, data) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.sign");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      if (algName !== "HMAC") throw subtleError("Unrecognized algorithm name");
      var b = requireKeyUsage(key, "sign");
      return bufferFromBytes(hmacSubtle(b.algorithm.hash.name, b.bytes,
        toBytes(data, "data")));
    });
  });
  defMethod(subtleProto, "verify", function (algorithm, key, signature, data) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.verify");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      if (algName !== "HMAC") throw subtleError("Unrecognized algorithm name");
      var b = requireKeyUsage(key, "verify");
      var expected = hmacSubtle(b.algorithm.hash.name, b.bytes,
        toBytes(data, "data"));
      var given = toBytes(signature, "signature");
      if (given.length !== expected.length) return false;
      var diff = 0;
      for (var i = 0; i < given.length; i++) diff |= given[i] ^ expected[i];
      return diff === 0;
    });
  });
  defMethod(subtleProto, "encrypt", function (algorithm, key, data) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.encrypt");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      var b = requireKeyUsage(key, "encrypt");
      return bufferFromBytes(aesEncryptDecrypt(algName, algorithm,
        b.bytes, toBytes(data, "data"), false));
    });
  });
  defMethod(subtleProto, "decrypt", function (algorithm, key, data) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.decrypt");
    return subtlePromise(function () {
      var algName = subtleAlgName(algorithm);
      var b = requireKeyUsage(key, "decrypt");
      return bufferFromBytes(aesEncryptDecrypt(algName, algorithm,
        b.bytes, toBytes(data, "data"), true));
    });
  });
  defMethod(subtleProto, "deriveBits", function (algorithm, baseKey, length) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.deriveBits");
    return subtlePromise(function () {
      requireKeyUsage(baseKey, "deriveBits");
      return bufferFromBytes(deriveBitsSubtle(algorithm, baseKey, length));
    });
  });
  defMethod(subtleProto, "deriveKey", function (algorithm, baseKey, derivedKeyAlgorithm, extractable, usages) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.deriveKey");
    return subtlePromise(function () {
      requireKeyUsage(baseKey, "deriveKey");
      var derivedName = subtleAlgName(derivedKeyAlgorithm);
      var checked = checkUsages(derivedName, usages);
      var bits;
      if (derivedName === "HMAC") {
        var hash = normalizeAlgorithm(derivedKeyAlgorithm.hash || "SHA-256")
          .name.toUpperCase();
        bits = derivedKeyAlgorithm.length !== undefined
          ? Number(derivedKeyAlgorithm.length)
          : hashBlockSize(hash) * 8;
      } else if (derivedName.indexOf("AES-") === 0) {
        bits = Number(derivedKeyAlgorithm.length || 256);
      } else {
        throw subtleError("Unrecognized algorithm name");
      }
      var bytes = deriveBitsSubtle(algorithm, baseKey, bits);
      return makeCryptoKey("secret", extractable,
        keyAlgorithmFor(derivedName, derivedKeyAlgorithm, bytes.length),
        checked, bytes);
    });
  });
  defMethod(subtleProto, "wrapKey", function (format, key, wrappingKey, wrapAlgorithm) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.wrapKey");
    var self = this;
    return subtlePromise(function () {
      var wb = requireKeyUsage(wrappingKey, "wrapKey");
      var b = cryptoKeyBrand.get(key);
      if (!b) throw new TypeError("key: not a CryptoKey");
      if (!b.extractable)
        throw subtleError("key is not extractable", "InvalidAccessError");
      var exported;
      if (format === "raw") exported = b.bytes.slice();
      else if (format === "jwk") {
        exported = utf8Encode(JSON.stringify({
          key_ops: b.usages.slice(), ext: true,
          alg: jwkAlgName(b.algorithm.name, b.bytes.length,
            b.algorithm.hash && b.algorithm.hash.name),
          kty: "oct", k: b64UrlEncode(b.bytes)
        }));
      } else throw subtleError("Unsupported key format: " + format);
      var algName = subtleAlgName(wrapAlgorithm);
      if (algName === "AES-KW")
        return bufferFromBytes(aesKwWrap(wb.bytes, exported, false));
      return bufferFromBytes(aesEncryptDecrypt(algName, wrapAlgorithm,
        wb.bytes, exported, false));
    });
  });
  defMethod(subtleProto, "unwrapKey", function (format, wrappedKey, unwrappingKey, unwrapAlgorithm, unwrappedKeyAlgorithm, extractable, usages) {
    brand(subtleBrand, this, "SubtleCrypto.prototype.unwrapKey");
    return subtlePromise(function () {
      var wb = requireKeyUsage(unwrappingKey, "unwrapKey");
      var algName = subtleAlgName(unwrapAlgorithm);
      var wrapped = toBytes(wrappedKey, "wrappedKey");
      var exported = algName === "AES-KW"
        ? aesKwWrap(wb.bytes, wrapped, true)
        : aesEncryptDecrypt(algName, unwrapAlgorithm, wb.bytes,
            wrapped, true);
      var derivedName = subtleAlgName(unwrappedKeyAlgorithm);
      var checked = checkUsages(derivedName, usages);
      var bytes;
      if (format === "raw") bytes = exported;
      else if (format === "jwk") {
        var jwk = JSON.parse(utf8Decode(exported, false, false, false).text);
        bytes = b64UrlDecode(jwk.k);
      } else throw subtleError("Unsupported key format: " + format);
      return makeCryptoKey("secret", extractable,
        keyAlgorithmFor(derivedName, unwrappedKeyAlgorithm, bytes.length),
        checked, bytes);
    });
  });

  iface("SubtleCrypto", SubtleCrypto, subtleProto);
  var subtleObj = Object.create(subtleProto);
  subtleBrand.set(subtleObj, true);

  var cryptoBrand = new WeakMap();
  function Crypto() {
    throw new TypeError("Crypto: illegal constructor");
  }
  var cryptoProto = {};
  defGetter(cryptoProto, "subtle", function () {
    brand(cryptoBrand, this, "Crypto.prototype.subtle");
    return subtleObj;
  });
  defMethod(cryptoProto, "getRandomValues", function (array) {
    brand(cryptoBrand, this, "Crypto.prototype.getRandomValues");
    if (!isTypedArray(array) ||
        ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array",
         "Uint16Array", "Int32Array", "Uint32Array", "BigInt64Array",
         "BigUint64Array"].indexOf(array[Symbol.toStringTag]) < 0)
      throw new DOMException(
        "The data argument must be an integer-type TypedArray",
        "TypeMismatchError");
    if (array.byteLength > 65536)
      throw new DOMException(
        "The requested length exceeds 65,536 bytes",
        "QuotaExceededError");
    var bytes = b64ToBytes(hostRandomB64(array.byteLength) || "");
    var internal = viewBrand.get(array);
    bufWriteArray(bufferBrand.get(internal.buffer),
                  internal.byteOffset, bytes, 0,
                  bytes.length);
    return array;
  });
  defMethod(cryptoProto, "randomUUID", function () {
    brand(cryptoBrand, this, "Crypto.prototype.randomUUID");
    var bytes = b64ToBytes(hostRandomB64(16) || "");
    while (bytes.length < 16) bytes.push(0);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = bytes.map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" +
      hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  });
  iface("Crypto", Crypto, cryptoProto);
  var cryptoObj = Object.create(cryptoProto);
  cryptoBrand.set(cryptoObj, true);

  // ---- performance / navigator ----
  function perfNow() {
    return (nowUs() - startUs) / 1000;
  }
  timeOrigin = Date.now() - perfNow();
  var performanceBrand = new WeakMap();
  function Performance() {
    throw new TypeError("Performance: illegal constructor");
  }
  var performanceProto = Object.create(eventTargetProto);
  defGetter(performanceProto, "timeOrigin", function () {
    brand(performanceBrand, this, "Performance.prototype.timeOrigin");
    return timeOrigin;
  });
  defMethod(performanceProto, "now", function () {
    brand(performanceBrand, this, "Performance.prototype.now");
    return perfNow();
  });
  defMethod(performanceProto, "toJSON", function () {
    brand(performanceBrand, this, "Performance.prototype.toJSON");
    return { timeOrigin: timeOrigin };
  });
  // mark/measure entries (basic; no resource timing in CLI)
  var perfEntries = [];
  function PerformanceEntry() {
    throw new TypeError("PerformanceEntry: illegal constructor");
  }
  var performanceEntryProto = {};
  ["name", "entryType", "startTime", "duration"].forEach(function (p) {
    defGetter(performanceEntryProto, p, function () {
      var b = perfEntryBrand.get(this);
      if (!b) throw new TypeError("PerformanceEntry: illegal invocation");
      return b[p];
    });
  });
  defMethod(performanceEntryProto, "toJSON", function () {
    var b = perfEntryBrand.get(this);
    if (!b) throw new TypeError("PerformanceEntry: illegal invocation");
    return { name: b.name, entryType: b.entryType,
             startTime: b.startTime, duration: b.duration };
  });
  iface("PerformanceEntry", PerformanceEntry, performanceEntryProto);
  var perfEntryBrand = new WeakMap();
  function makePerfEntry(name, entryType, startTime, duration, proto) {
    var entry = Object.create(proto || performanceEntryProto);
    perfEntryBrand.set(entry, {
      name: name, entryType: entryType,
      startTime: startTime, duration: duration
    });
    return entry;
  }
  function PerformanceMark(name, options) {
    requireNew(this, PerformanceMark, "PerformanceMark");
    var startTime = options && options.startTime !== undefined
      ? Number(options.startTime) : perfNow();
    perfEntryBrand.set(this, {
      name: String(name), entryType: "mark",
      startTime: startTime, duration: 0,
      detail: options && options.detail !== undefined ? options.detail : null
    });
  }
  var performanceMarkProto = Object.create(performanceEntryProto);
  defGetter(performanceMarkProto, "detail", function () {
    var b = perfEntryBrand.get(this);
    if (!b) throw new TypeError("PerformanceMark: illegal invocation");
    return b.detail === undefined ? null : b.detail;
  });
  iface("PerformanceMark", PerformanceMark, performanceMarkProto);
  Object.setPrototypeOf(PerformanceMark, PerformanceEntry);
  function PerformanceMeasure(name, options) {
    requireNew(this, PerformanceMeasure, "PerformanceMeasure");
    options = options || {};
    perfEntryBrand.set(this, {
      name: String(name), entryType: "measure",
      startTime: options.start !== undefined ? Number(options.start) : 0,
      duration: options.duration !== undefined ? Number(options.duration) : 0,
      detail: options.detail !== undefined ? options.detail : null
    });
  }
  var performanceMeasureProto = Object.create(performanceEntryProto);
  defGetter(performanceMeasureProto, "detail", function () {
    var b = perfEntryBrand.get(this);
    if (!b) throw new TypeError("PerformanceMeasure: illegal invocation");
    return b.detail === undefined ? null : b.detail;
  });
  iface("PerformanceMeasure", PerformanceMeasure, performanceMeasureProto);
  Object.setPrototypeOf(PerformanceMeasure, PerformanceEntry);
  function findMarkTime(name) {
    for (var i = perfEntries.length - 1; i >= 0; i--) {
      var b = perfEntryBrand.get(perfEntries[i]);
      if (b.entryType === "mark" && b.name === name) return b.startTime;
    }
    throw new DOMException(
      "The mark '" + name + "' does not exist", "SyntaxError");
  }
  defMethod(performanceProto, "mark", function (name) {
    var options = arguments[1];
    brand(performanceBrand, this, "Performance.prototype.mark");
    var entry = new PerformanceMark(name, options);
    perfEntries.push(entry);
    perfNotify(entry);
    return entry;
  });
  defMethod(performanceProto, "measure", function (name, startOrOptions, endMark) {
    brand(performanceBrand, this, "Performance.prototype.measure");
    var start = 0, end = perfNow(), detail = null;
    if (startOrOptions !== null && typeof startOrOptions === "object") {
      var opts = startOrOptions;
      if (opts.start !== undefined)
        start = typeof opts.start === "string"
          ? findMarkTime(opts.start) : Number(opts.start);
      if (opts.end !== undefined)
        end = typeof opts.end === "string"
          ? findMarkTime(opts.end) : Number(opts.end);
      if (opts.duration !== undefined) end = start + Number(opts.duration);
      if (opts.detail !== undefined) detail = opts.detail;
    } else {
      if (startOrOptions !== undefined)
        start = typeof startOrOptions === "string"
          ? findMarkTime(startOrOptions) : Number(startOrOptions);
      if (endMark !== undefined)
        end = typeof endMark === "string"
          ? findMarkTime(endMark) : Number(endMark);
    }
    var entry = Object.create(performanceMeasureProto);
    perfEntryBrand.set(entry, {
      name: String(name), entryType: "measure",
      startTime: start, duration: end - start, detail: detail
    });
    perfEntries.push(entry);
    perfNotify(entry);
    return entry;
  });
  defMethod(performanceProto, "getEntries", function () {
    brand(performanceBrand, this, "Performance.prototype.getEntries");
    return perfEntries.slice();
  });
  defMethod(performanceProto, "getEntriesByType", function (type) {
    brand(performanceBrand, this, "Performance.prototype.getEntriesByType");
    return perfEntries.filter(function (e) {
      return perfEntryBrand.get(e).entryType === String(type);
    });
  });
  defMethod(performanceProto, "getEntriesByName", function (name, type) {
    brand(performanceBrand, this, "Performance.prototype.getEntriesByName");
    return perfEntries.filter(function (e) {
      var b = perfEntryBrand.get(e);
      return b.name === String(name) &&
        (type === undefined || b.entryType === String(type));
    });
  });
  defMethod(performanceProto, "clearMarks", function (name) {
    brand(performanceBrand, this, "Performance.prototype.clearMarks");
    perfEntries = perfEntries.filter(function (e) {
      var b = perfEntryBrand.get(e);
      return !(b.entryType === "mark" &&
               (name === undefined || b.name === String(name)));
    });
  });
  defMethod(performanceProto, "clearMeasures", function (name) {
    brand(performanceBrand, this, "Performance.prototype.clearMeasures");
    perfEntries = perfEntries.filter(function (e) {
      var b = perfEntryBrand.get(e);
      return !(b.entryType === "measure" &&
               (name === undefined || b.name === String(name)));
    });
  });
  var eluStart = null;
  defMethod(performanceProto, "eventLoopUtilization",
    function (utilization1, utilization2) {
      brand(performanceBrand, this,
        "Performance.prototype.eventLoopUtilization");
      var now = performanceObj.now();
      if (eluStart === null) eluStart = now;
      if (utilization1 && typeof utilization1 === "object") {
        var baseActive = utilization2 &&
          typeof utilization2 === "object"
          ? utilization2.active : now - eluStart;
        var activeMs = Math.max(0,
          baseActive - (utilization1.active || 0));
        return { idle: 0, active: activeMs,
                 utilization: activeMs > 0 ? 1 : 0 };
      }
      var active = Math.max(0, now - eluStart);
      return { idle: 0, active: active,
               utilization: active > 0 ? 1 : 0 };
    });
  defMethod(performanceProto, "clearResourceTimings", function () {
    brand(performanceBrand, this, "Performance.prototype.clearResourceTimings");
  });
  defMethod(performanceProto, "setResourceTimingBufferSize", function () {
    brand(performanceBrand, this,
      "Performance.prototype.setResourceTimingBufferSize");
  });
  defHandlerProp(performanceProto, "onresourcetimingbufferfull",
    "resourcetimingbufferfull");
  iface("Performance", Performance, performanceProto);
  Object.setPrototypeOf(Performance, EventTarget);
  var performanceObj = Object.create(performanceProto);
  performanceBrand.set(performanceObj, true);
  initEventTarget(performanceObj);


  // ---- PerformanceObserver (round 148) ----
  var perfObservers = [];
  function PerformanceEntryList(entries) { this._entries = entries; }
  var perfEntryListProto = {};
  defMethod(perfEntryListProto, "getEntries", function () {
    return this._entries.slice();
  });
  defMethod(perfEntryListProto, "getEntriesByType", function (type) {
    return this._entries.filter(function (e) {
      return perfEntryBrand.get(e).entryType === String(type);
    });
  });
  defMethod(perfEntryListProto, "getEntriesByName", function (name, type) {
    return this._entries.filter(function (e) {
      var b = perfEntryBrand.get(e);
      return b.name === String(name) &&
        (type === undefined || b.entryType === String(type));
    });
  });
  iface("PerformanceEntryList", PerformanceEntryList, perfEntryListProto);
  var perfObserverBrand = new WeakMap();
  function PerformanceObserver(callback) {
    requireNew(this, PerformanceObserver, "PerformanceObserver");
    if (typeof callback !== "function") {
      var err = new TypeError(
        'The "callback" argument must be of type function. Received ' +
        nodeReceived(callback));
      err.code = "ERR_INVALID_ARG_TYPE";
      throw err;
    }
    perfObserverBrand.set(this, {
      callback: callback, types: null, queue: [], scheduled: false
    });
    perfObservers.push(this);
  }
  var perfObserverProto = {};
  function perfObserverSchedule(observer) {
    var b = perfObserverBrand.get(observer);
    if (!b || b.scheduled || !b.queue.length) return;
    b.scheduled = true;
    queueTask(function () {
      b.scheduled = false;
      if (!b.queue.length) return;
      var entries = b.queue;
      b.queue = [];
      try {
        b.callback.call(observer,
          new PerformanceEntryList(entries), observer);
      } catch (e) { pendingUncaught.push(e); }
    });
  }
  function perfNotify(entry) {
    var type = perfEntryBrand.get(entry).entryType;
    perfObservers.slice().forEach(function (observer) {
      var b = perfObserverBrand.get(observer);
      if (b && b.types && b.types.indexOf(type) >= 0) {
        b.queue.push(entry);
        perfObserverSchedule(observer);
      }
    });
  }
  defMethod(perfObserverProto, "observe", function (options) {
    var b = brand(perfObserverBrand, this,
      "PerformanceObserver.prototype.observe");
    options = options || {};
    var types = null;
    if (options.entryTypes !== undefined) {
      types = Array.from(options.entryTypes, String);
    } else if (options.type !== undefined) {
      types = [String(options.type)];
    }
    if (!types) {
      var err = new TypeError(
        'The "options.entryTypes" and "options.type" arguments ' +
        "must be specified");
      err.code = "ERR_INVALID_ARG_VALUE";
      throw err;
    }
    b.types = types;
    if (options.buffered && options.type !== undefined) {
      perfEntries.forEach(function (entry) {
        if (types.indexOf(perfEntryBrand.get(entry).entryType) >= 0 &&
            b.queue.indexOf(entry) < 0)
          b.queue.push(entry);
      });
      perfObserverSchedule(this);
    }
  });
  defMethod(perfObserverProto, "disconnect", function () {
    var b = brand(perfObserverBrand, this,
      "PerformanceObserver.prototype.disconnect");
    b.types = null;
    b.queue = [];
  });
  defMethod(perfObserverProto, "takeRecords", function () {
    var b = brand(perfObserverBrand, this,
      "PerformanceObserver.prototype.takeRecords");
    var entries = b.queue;
    b.queue = [];
    return entries;
  });
  iface("PerformanceObserver", PerformanceObserver, perfObserverProto);
  Object.defineProperty(PerformanceObserver, "supportedEntryTypes", {
    value: Object.freeze(["dns", "function", "gc", "http", "http2",
      "mark", "measure", "net", "quic", "resource"]),
    enumerable: true, configurable: true
  });
  // Spec name for the observer callback list; the shorter
  // PerformanceEntryList name stays as an alias.
  var PerformanceObserverEntryList = PerformanceEntryList;
  defGlobal("PerformanceObserverEntryList",
    PerformanceObserverEntryList, false);
  function PerformanceResourceTiming() {
    throw new TypeError("Illegal constructor");
  }
  var perfResourceTimingProto =
    Object.create(performanceEntryProto);
  ["initiatorType", "nextHopProtocol", "workerStart",
   "redirectStart", "redirectEnd", "fetchStart",
   "domainLookupStart", "domainLookupEnd", "connectStart",
   "connectEnd", "secureConnectionStart", "requestStart",
   "responseStart", "responseEnd", "transferSize",
   "encodedBodySize", "decodedBodySize", "responseStatus",
   "serverTiming"].forEach(function (prop) {
    defGetter(perfResourceTimingProto, prop, function () {
      var b = perfEntryBrand.get(this);
      if (!b)
        throw new TypeError(
          "PerformanceResourceTiming: illegal invocation");
      if (prop === "serverTiming") return Object.freeze([]);
      if (prop === "initiatorType" || prop === "nextHopProtocol")
        return b[prop] || "";
      return b[prop] || 0;
    });
  });
  iface("PerformanceResourceTiming", PerformanceResourceTiming,
    perfResourceTimingProto);
  Object.setPrototypeOf(PerformanceResourceTiming,
    PerformanceEntry);

  // ---- Web Locks + Scheduler (round 147) ----
  // Same-realm LockManager: exclusive/shared, ifAvailable,
  // steal, AbortSignal, query. Scheduler: postTask priorities
  // (user-blocking > user-visible > background) and yield().
  var lockBrand = new WeakMap();
  function Lock(name, mode) {
    lockBrand.set(this, { name: name, mode: mode });
  }
  var lockProto = {};
  ["name", "mode"].forEach(function (prop) {
    defGetter(lockProto, prop, function () {
      var b = lockBrand.get(this);
      if (!b) throw new TypeError("Lock: illegal invocation");
      return b[prop];
    });
  });
  iface("Lock", Lock, lockProto);
  var lockState = { held: [], pending: [] };
  function lockCanGrant(req) {
    return !lockState.held.some(function (held) {
      return held.name === req.name &&
        (held.mode === "exclusive" || req.mode === "exclusive");
    });
  }
  function lockGrant(req) {
    lockState.held.push(req);
    var lock = new Lock(req.name, req.mode);
    req.lock = lock;
    var result;
    try { result = req.callback(lock); }
    catch (e) { result = Promise.reject(e); }
    Promise.resolve(result).then(function (value) {
      lockRelease(req);
      req.resolve(value);
    }, function (error) {
      lockRelease(req);
      req.reject(error);
    });
  }
  function lockRelease(req) {
    var idx = lockState.held.indexOf(req);
    if (idx >= 0) lockState.held.splice(idx, 1);
    // grant pending requests in FIFO order where possible
    var progressed = true;
    while (progressed) {
      progressed = false;
      for (var i = 0; i < lockState.pending.length; i++) {
        var pending = lockState.pending[i];
        if (lockCanGrant(pending)) {
          lockState.pending.splice(i, 1);
          if (pending.onAbort && pending.signal)
            pending.signal.removeEventListener("abort", pending.onAbort);
          lockGrant(pending);
          progressed = true;
          break;
        }
      }
    }
  }
  function LockManager() {}
  var lockManagerProto = {};
  defMethod(lockManagerProto, "request", function (name, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    options = options || {};
    name = String(name);
    if (typeof callback !== "function")
      return Promise.reject(new TypeError(
        "LockManager.request: callback is not a function"));
    var mode = options.mode === undefined ? "exclusive" : String(options.mode);
    if (mode !== "exclusive" && mode !== "shared")
      return Promise.reject(new TypeError(
        "LockManager.request: mode must be 'exclusive' or 'shared'"));
    if (options.signal && options.signal.aborted)
      return Promise.reject(options.signal.reason);
    return new Promise(function (resolve, reject) {
      var req = {
        name: name, mode: mode, callback: callback,
        resolve: resolve, reject: reject,
        signal: options.signal || null, onAbort: null
      };
      if (options.steal) {
        lockState.held = lockState.held.filter(function (held) {
          if (held.name === name) {
            held.reject(new DOMException(
              "Lock was stolen", "AbortError"));
            return false;
          }
          return true;
        });
        lockGrant(req);
        return;
      }
      if (lockCanGrant(req) &&
          !lockState.pending.some(function (p) { return p.name === name; })) {
        lockGrant(req);
        return;
      }
      if (options.ifAvailable) {
        var result;
        try { result = callback(null); }
        catch (e) { reject(e); return; }
        Promise.resolve(result).then(resolve, reject);
        return;
      }
      if (req.signal) {
        req.onAbort = function () {
          var idx = lockState.pending.indexOf(req);
          if (idx >= 0) {
            lockState.pending.splice(idx, 1);
            reject(req.signal.reason);
          }
        };
        req.signal.addEventListener("abort", req.onAbort, { once: true });
      }
      lockState.pending.push(req);
    });
  });
  defMethod(lockManagerProto, "query", function () {
    function snapshot(list) {
      return list.map(function (req) {
        return { name: req.name, mode: req.mode, clientId: "tok-js" };
      });
    }
    return Promise.resolve({
      held: snapshot(lockState.held),
      pending: snapshot(lockState.pending)
    });
  });
  iface("LockManager", LockManager, lockManagerProto);
  var lockManagerObj = Object.create(lockManagerProto);

  var schedulerQueues = {
    "user-blocking": [], "user-visible": [], "background": []
  };
  var schedulerScheduled = false;
  function schedulerPump() {
    schedulerScheduled = false;
    var priorities = ["user-blocking", "user-visible", "background"];
    for (var i = 0; i < priorities.length; i++) {
      var queue = schedulerQueues[priorities[i]];
      if (queue.length) {
        var task = queue.shift();
        if (schedulerQueues["user-blocking"].length ||
            schedulerQueues["user-visible"].length ||
            schedulerQueues["background"].length)
          schedulerSchedule();
        if (task.signal && task.signal.aborted) {
          task.reject(task.signal.reason);
          return;
        }
        try { task.resolve(task.callback()); }
        catch (e) { task.reject(e); }
        return;
      }
    }
  }
  function schedulerSchedule() {
    if (schedulerScheduled) return;
    schedulerScheduled = true;
    queueTask(schedulerPump);
  }
  function Scheduler() {}
  var schedulerProto = {};
  defMethod(schedulerProto, "postTask", function (callback, options) {
    options = options || {};
    var priority = options.priority === undefined
      ? "user-visible" : String(options.priority);
    if (!schedulerQueues[priority])
      return Promise.reject(new TypeError(
        "Scheduler.postTask: invalid priority '" + priority + "'"));
    if (typeof callback !== "function")
      return Promise.reject(new TypeError(
        "Scheduler.postTask: callback is not a function"));
    if (options.signal && options.signal.aborted)
      return Promise.reject(options.signal.reason);
    return new Promise(function (resolve, reject) {
      var task = { callback: callback, resolve: resolve,
                   reject: reject, signal: options.signal || null };
      var delay = Number(options.delay) || 0;
      if (delay > 0) {
        setTimeoutFn(function () {
          schedulerQueues[priority].push(task);
          schedulerSchedule();
        }, delay);
      } else {
        schedulerQueues[priority].push(task);
        schedulerSchedule();
      }
    });
  });
  defMethod(schedulerProto, "yield", function (options) {
    options = options || {};
    return this.postTask(function () {}, options);
  });
  iface("Scheduler", Scheduler, schedulerProto);
  var schedulerObj = Object.create(schedulerProto);

  var navigatorObj = {};
  Object.defineProperties(navigatorObj, {
    userAgent: { value: "tok-js/" + VERSION, enumerable: true },
    language: { value: "en-US", enumerable: true },
    languages: { value: Object.freeze(["en-US"]), enumerable: true },
    onLine: { value: true, enumerable: true },
    hardwareConcurrency: {
      value: hostInfo.cpus || 1, enumerable: true
    },
    platform: { value: hostInfo.platform || "linux", enumerable: true },
    cookieEnabled: { value: true, enumerable: true },
    maxTouchPoints: { value: 0, enumerable: true },
    pdfViewerEnabled: { value: true, enumerable: true },
    webdriver: { value: false, enumerable: true },
    locks: { value: lockManagerObj, enumerable: true }
  });
  Object.defineProperty(navigatorObj, Symbol.toStringTag,
    { value: "Navigator", configurable: true });
  function Navigator() {
    throw new TypeError("Illegal constructor");
  }
  var navigatorProto = {};
  ["userAgent", "language", "languages", "onLine",
   "hardwareConcurrency", "platform", "cookieEnabled",
   "maxTouchPoints", "pdfViewerEnabled", "webdriver", "locks"]
    .forEach(function (prop) {
      defGetter(navigatorProto, prop, function () {
        return navigatorObj[prop];
      });
    });
  iface("Navigator", Navigator, navigatorProto);
  Object.setPrototypeOf(navigatorObj, navigatorProto);

  // ---- MessageChannel / MessagePort / BroadcastChannel ----
  var messagePortBrand = new WeakMap();
  function makeMessagePort() {
    var port = Object.create(messagePortProto);
    initEventTarget(port);
    messagePortBrand.set(port, {
      entangled: null, queue: [], started: false, closed: false,
      refd: true, countedRef: false
    });
    return port;
  }
  function portUpdateRef(port) {
    var b = messagePortBrand.get(port);
    var shouldCount = b.started && !b.closed && b.refd;
    if (shouldCount && !b.countedRef) { refdIdle++; b.countedRef = true; }
    if (!shouldCount && b.countedRef) { refdIdle--; b.countedRef = false; }
  }
  function portDeliver(port) {
    var b = messagePortBrand.get(port);
    if (!b.started || b.closed) return;
    while (b.queue.length) {
      var item = b.queue.shift();
      queueTask(function () {
        if (!messagePortBrand.get(port).closed) {
          port.dispatchEvent(new MessageEvent("message", {
            data: item.data, ports: item.ports
          }));
        }
      });
    }
  }
  function MessagePort() {
    throw new TypeError("MessagePort: illegal constructor");
  }
  var messagePortProto = Object.create(eventTargetProto);
  defMethod(messagePortProto, "postMessage", function (message, options) {
    var b = brand(messagePortBrand, this, "MessagePort.prototype.postMessage");
    if (b.closed || !b.entangled) return;
    var transfer = [];
    if (Array.isArray(options)) transfer = options;
    else if (options && options.transfer) transfer = options.transfer;
    var ports = [];
    transfer.forEach(function (item) {
      if (messagePortBrand.has(item)) ports.push(item);
    });
    var data = structuredCloneFn(message, { transfer: transfer });
    var target = b.entangled;
    var tb = messagePortBrand.get(target);
    if (tb.closed) return;
    tb.queue.push({ data: data, ports: ports });
    portDeliver(target);
  });
  defMethod(messagePortProto, "start", function () {
    var b = brand(messagePortBrand, this, "MessagePort.prototype.start");
    b.started = true;
    portUpdateRef(this);
    portDeliver(this);
  });
  defMethod(messagePortProto, "close", function () {
    var b = brand(messagePortBrand, this, "MessagePort.prototype.close");
    b.closed = true;
    b.queue = [];
    portUpdateRef(this);
  });
  // Node-shaped keep-alive controls (not WinterTC, harmless)
  defMethod(messagePortProto, "ref", function () {
    var b = brand(messagePortBrand, this, "MessagePort.prototype.ref");
    b.refd = true;
    portUpdateRef(this);
    return this;
  });
  defMethod(messagePortProto, "unref", function () {
    var b = brand(messagePortBrand, this, "MessagePort.prototype.unref");
    b.refd = false;
    portUpdateRef(this);
    return this;
  });
  defMethod(messagePortProto, "hasRef", function () {
    var b = brand(messagePortBrand, this,
      "MessagePort.prototype.hasRef");
    return b.started && b.refd && !b.closed;
  });
  iface("MessagePort", MessagePort, messagePortProto);
  defHandlerProp(messagePortProto, "onmessage", "message");
  defHandlerProp(messagePortProto, "onmessageerror", "messageerror");
  // Setting onmessage starts the port (spec); wrap the setter.
  (function () {
    var desc = Object.getOwnPropertyDescriptor(messagePortProto, "onmessage");
    Object.defineProperty(messagePortProto, "onmessage", {
      configurable: true, enumerable: true,
      get: desc.get,
      set: function (fn) {
        desc.set.call(this, fn);
        if (typeof fn === "function") this.start();
      }
    });
  })();

  var messageChannelBrand = new WeakMap();
  function MessageChannel() {
    requireNew(this, MessageChannel, "MessageChannel");
    var port1 = makeMessagePort();
    var port2 = makeMessagePort();
    messagePortBrand.get(port1).entangled = port2;
    messagePortBrand.get(port2).entangled = port1;
    messageChannelBrand.set(this, { port1: port1, port2: port2 });
  }
  var messageChannelProto = {};
  defGetter(messageChannelProto, "port1", function () {
    return brand(messageChannelBrand, this,
      "MessageChannel.prototype.port1").port1;
  });
  defGetter(messageChannelProto, "port2", function () {
    return brand(messageChannelBrand, this,
      "MessageChannel.prototype.port2").port2;
  });
  iface("MessageChannel", MessageChannel, messageChannelProto);

  var broadcastBrand = new WeakMap();
  var broadcastChannels = new Map(); // name -> Set of channels
  function BroadcastChannel(name) {
    requireNew(this, BroadcastChannel, "BroadcastChannel");
    if (arguments.length < 1)
      throw new TypeError("BroadcastChannel constructor: name is required");
    initEventTarget(this);
    name = String(name);
    broadcastBrand.set(this, { name: name, closed: false, refd: true });
    if (!broadcastChannels.has(name))
      broadcastChannels.set(name, new Set());
    broadcastChannels.get(name).add(this);
    refdIdle++; // open channel keeps the loop alive (Node/Bun shape)
  }
  var broadcastProto = Object.create(eventTargetProto);
  defGetter(broadcastProto, "name", function () {
    return brand(broadcastBrand, this, "BroadcastChannel.prototype.name").name;
  });
  defMethod(broadcastProto, "postMessage", function (message) {
    var b = brand(broadcastBrand, this,
      "BroadcastChannel.prototype.postMessage");
    if (b.closed)
      throw new DOMException("BroadcastChannel is closed", "InvalidStateError");
    var data = structuredCloneFn(message);
    var peers = broadcastChannels.get(b.name);
    if (!peers) return;
    var self = this;
    peers.forEach(function (peer) {
      if (peer === self) return;
      if (broadcastBrand.get(peer).closed) return;
      queueTask(function () {
        if (!broadcastBrand.get(peer).closed) {
          peer.dispatchEvent(new MessageEvent("message", {
            data: structuredCloneFn(data), origin: ""
          }));
        }
      });
    });
  });
  defMethod(broadcastProto, "close", function () {
    var b = brand(broadcastBrand, this, "BroadcastChannel.prototype.close");
    if (b.closed) return;
    b.closed = true;
    var peers = broadcastChannels.get(b.name);
    if (peers) peers.delete(this);
    if (b.refd) refdIdle--;
  });
  defMethod(broadcastProto, "ref", function () {
    var b = brand(broadcastBrand, this, "BroadcastChannel.prototype.ref");
    if (!b.refd && !b.closed) { b.refd = true; refdIdle++; }
    return this;
  });
  defMethod(broadcastProto, "unref", function () {
    var b = brand(broadcastBrand, this, "BroadcastChannel.prototype.unref");
    if (b.refd && !b.closed) { b.refd = false; refdIdle--; }
    return this;
  });
  iface("BroadcastChannel", BroadcastChannel, broadcastProto);
  defHandlerProp(broadcastProto, "onmessage", "message");
  defHandlerProp(broadcastProto, "onmessageerror", "messageerror");

  // ---- Streams ----
  var readableBrand = new WeakMap();
  var readableControllerBrand = new WeakMap();
  var readableReaderBrand = new WeakMap();
  var byobReaderBrand = new WeakMap();
  var byobRequestBrand = new WeakMap();
  var writableBrand = new WeakMap();
  var writableControllerBrand = new WeakMap();
  var writableWriterBrand = new WeakMap();
  var transformBrand = new WeakMap();
  var transformControllerBrand = new WeakMap();

  var queuingBrand = new WeakMap();
  function initQueuingStrategy(self, options) {
    var hwm = options && options.highWaterMark;
    hwm = hwm === undefined ? 1 : Number(hwm);
    if (!(hwm >= 0)) throw new RangeError("Invalid highWaterMark");
    queuingBrand.set(self, hwm);
  }
  function CountQueuingStrategy(options) {
    requireNew(this, CountQueuingStrategy, "CountQueuingStrategy");
    initQueuingStrategy(this, options);
  }
  var countStrategyProto = {};
  defGetter(countStrategyProto, "highWaterMark", function () {
    return brand(queuingBrand, this,
      "CountQueuingStrategy.prototype.highWaterMark");
  });
  defMethod(countStrategyProto, "size", function () { return 1; });
  iface("CountQueuingStrategy", CountQueuingStrategy, countStrategyProto);
  function ByteLengthQueuingStrategy(options) {
    requireNew(this, ByteLengthQueuingStrategy, "ByteLengthQueuingStrategy");
    initQueuingStrategy(this, options);
  }
  var byteStrategyProto = {};
  defGetter(byteStrategyProto, "highWaterMark", function () {
    return brand(queuingBrand, this,
      "ByteLengthQueuingStrategy.prototype.highWaterMark");
  });
  defMethod(byteStrategyProto, "size", function (chunk) {
    return chunk && typeof chunk.byteLength === "number"
      ? chunk.byteLength : 0;
  });
  iface("ByteLengthQueuingStrategy", ByteLengthQueuingStrategy,
        byteStrategyProto);
  function strategyHWM(strategy, fallback) {
    if (strategy && typeof strategy.highWaterMark === "number")
      return strategy.highWaterMark;
    return fallback;
  }
  function strategySize(strategy, chunk) {
    if (strategy && typeof strategy.size === "function") {
      var size = Number(strategy.size(chunk));
      if (!(size >= 0)) throw new RangeError("Invalid chunk size");
      return size;
    }
    return 1;
  }

  function ReadableStream(underlyingSource, strategy) {
    requireNew(this, ReadableStream, "ReadableStream");
    underlyingSource = underlyingSource || {};
    var isByte = underlyingSource.type === "bytes";
    if (underlyingSource.type !== undefined && !isByte)
      throw new TypeError(
        "The property 'source.type' is invalid. Received '" +
        String(underlyingSource.type) + "'");
    var autoAllocateChunkSize = 0;
    if (isByte &&
        underlyingSource.autoAllocateChunkSize !== undefined) {
      autoAllocateChunkSize =
        underlyingSource.autoAllocateChunkSize;
      if (typeof autoAllocateChunkSize !== "number" ||
          !Number.isInteger(autoAllocateChunkSize) ||
          autoAllocateChunkSize <= 0)
        throw new TypeError(
          "The property 'source.autoAllocateChunkSize' is " +
          "invalid. Received " +
          String(autoAllocateChunkSize));
    }
    if (isByte && strategy &&
        strategy.size !== undefined)
      throw new RangeError(
        "The property 'strategy.size' is invalid. Received " +
        (typeof strategy.size === "function"
          ? "[Function: " + (strategy.size.name || "size") + "]"
          : nodeReceived(strategy.size)));
    var state = {
      state: "readable", // readable | closed | errored
      queue: [], queueSize: 0,
      storedError: undefined,
      reader: null, disturbed: false,
      pullAlgorithm: typeof underlyingSource.pull === "function"
        ? function (c) { return underlyingSource.pull(c); } : null,
      cancelAlgorithm: typeof underlyingSource.cancel === "function"
        ? function (r) { return underlyingSource.cancel(r); } : null,
      hwm: strategyHWM(strategy, isByte ? 0 : 1),
      strategy: isByte ? null : (strategy || null),
      pulling: false, pullAgain: false,
      closeRequested: false,
      controller: null, stream: this,
      isByte: isByte,
      autoAllocateChunkSize: autoAllocateChunkSize,
      pendingPullIntos: [], byobRequest: null,
      started: false
    };
    readableBrand.set(this, state);
    var controller = Object.create(isByte ? byteControllerProto
                                           : readableControllerProto);
    readableControllerBrand.set(controller, { stream: this, state: state });
    state.controller = controller;
    var self = this, startResult;
    if (typeof underlyingSource.start === "function") {
      try {
        startResult = underlyingSource.start(controller);
      } catch (e) {
        startResult = Promise.reject(e);
      }
    }
    Promise.resolve(startResult)
      .then(function () {
        state.started = true;
        readablePull(self);
      }, function (e) { readableError(state, e); });
  }
  var readableProto = {};
  defGetter(readableProto, "locked", function () {
    return brand(readableBrand, this, "ReadableStream.prototype.locked")
      .reader !== null;
  });
  function readableDesiredSize(state) {
    if (state.state === "errored") return null;
    if (state.state === "closed") return 0;
    return state.hwm - state.queueSize;
  }
  function readerStateOf(state) {
    if (!state.reader) return null;
    return readableReaderBrand.get(state.reader) ||
           byobReaderBrand.get(state.reader) || null;
  }
  function invalidateByobRequest(state) {
    if (state.byobRequest) {
      var b = byobRequestBrand.get(state.byobRequest);
      if (b) b.valid = false;
      state.byobRequest = null;
    }
  }
  function transferArrayBuffer(buffer) {
    var b = bufferBrand.get(buffer);
    var out = new ArrayBuffer(b.len);
    bufCopy(bufferBrand.get(out), 0, b, 0, b.len);
    bufDetach(b);
    return out;
  }
  function descriptorView(desc, byteLength) {
    if (desc.kind === "DataView")
      return new DataView(desc.buffer, desc.byteOffset, byteLength);
    return new desc.ctor(desc.buffer, desc.byteOffset,
                         byteLength / desc.elementSize);
  }
  // Resolve a pull-into descriptor. Alignment leftovers
  // (bytesFilled not a multiple of the element size) go
  // back to the front of the queue for the next read,
  // matching Node (respond(3) on a Uint16Array view
  // delivers 2 bytes and queues the third).
  function fulfillDescriptor(state, desc, done) {
    var aligned = desc.bytesFilled -
      (desc.bytesFilled % desc.elementSize);
    var leftover = desc.bytesFilled - aligned;
    if (leftover > 0 && !done) {
      var chunk = new Uint8ArrayCtor(leftover);
      bufCopy(bufferBrand.get(chunk.buffer), 0,
              bufferBrand.get(desc.buffer),
              desc.byteOffset + aligned, leftover);
      state.queue.unshift({ chunk: chunk, size: leftover });
      state.queueSize += leftover;
    }
    if (done && desc.readerType === "default" &&
        desc.bytesFilled === 0)
      desc.resolve({ value: undefined, done: true });
    else
      desc.resolve({ value: descriptorView(desc, aligned),
                     done: done });
  }
  function processPullIntos(state) {
    while (state.pendingPullIntos.length && state.queue.length) {
      var desc = state.pendingPullIntos[0];
      if (desc.readerType === "default") break;
      var capacity = desc.byteLength - desc.bytesFilled;
      // When this fill satisfies min, copy only up to an
      // element boundary; the unaligned tail stays queued
      // (Node zeroes it in the delivered view's buffer).
      var copyLimit = Math.min(capacity, state.queueSize);
      if (desc.bytesFilled + copyLimit >= desc.minBytes)
        copyLimit = Math.floor(
          (desc.bytesFilled + copyLimit) / desc.elementSize) *
          desc.elementSize - desc.bytesFilled;
      var copied = 0;
      while (copied < copyLimit && state.queue.length) {
        var entry = state.queue[0];
        var entryInternal = viewBrand.get(entry.chunk);
        var n = Math.min(copyLimit - copied, entry.size);
        bufCopy(bufferBrand.get(desc.buffer),
                desc.byteOffset + desc.bytesFilled + copied,
                bufferBrand.get(entryInternal.buffer),
                entryInternal.byteOffset, n);
        copied += n;
        entry.size -= n;
        state.queueSize -= n;
        if (entry.size === 0) state.queue.shift();
        else entry.chunk = entry.chunk.subarray(n);
      }
      if (copied > 0) {
        desc.bytesFilled += copied;
        invalidateByobRequest(state);
      }
      if (desc.bytesFilled >= desc.minBytes) {
        state.pendingPullIntos.shift();
        fulfillDescriptor(state, desc, false);
        continue;
      }
      if (!state.queue.length) {
        if (state.closeRequested) {
          // Read begun after close with too few queued
          // bytes to satisfy min / element alignment.
          readableError(state, new TypeError(
            "Invalid state: ReadableStream closed"));
        }
        break;
      }
    }
  }
  function readableError(state, error) {
    if (state.state !== "readable") return;
    state.state = "errored";
    state.storedError = error;
    state.queue = [];
    state.queueSize = 0;
    invalidateByobRequest(state);
    var descriptors = state.pendingPullIntos;
    state.pendingPullIntos = [];
    descriptors.forEach(function (desc) { desc.reject(error); });
    if (state.reader) {
      var reader = readerStateOf(state);
      if (reader) {
        reader.readRequests.forEach(function (req) {
          req.reject(error);
        });
        reader.readRequests = [];
        reader.closedReject(error);
      }
    }
  }
  // Final close: resolves every pending read as done.
  // Controller close() is gentler (readableControllerClose):
  // a pending BYOB descriptor stays pending there until
  // respond(0), per spec / Node.
  function readableClose(state) {
    if (state.state !== "readable") return;
    state.state = "closed";
    state.closeRequested = true;
    invalidateByobRequest(state);
    var descriptors = state.pendingPullIntos;
    state.pendingPullIntos = [];
    descriptors.forEach(function (desc) {
      fulfillDescriptor(state, desc, true);
    });
    if (state.reader) {
      var reader = readerStateOf(state);
      if (reader) {
        reader.readRequests.forEach(function (req) {
          req.resolve({ value: undefined, done: true });
        });
        reader.readRequests = [];
        reader.closedResolve(undefined);
      }
    }
  }
  function readableControllerClose(state) {
    if (state.state !== "readable" || state.closeRequested)
      throw new TypeError(state.isByte
        ? "Invalid state: ReadableStream is already closed"
        : "ReadableStream controller: stream is not readable");
    if (state.isByte && state.pendingPullIntos.length &&
        state.pendingPullIntos[0].bytesFilled %
          state.pendingPullIntos[0].elementSize !== 0)
      throw new TypeError("Invalid state: Partial read");
    state.closeRequested = true;
    if (!state.queue.length && !state.pendingPullIntos.length)
      readableClose(state);
  }
  function readableEnqueue(state, chunk) {
    if (state.state !== "readable" || state.closeRequested)
      throw new TypeError(state.isByte
        ? "Invalid state: ReadableStream is already closed"
        : "ReadableStream controller: stream is not readable");
    if (state.isByte) {
      if (!isTypedArray(chunk) && !dataViewBrand.has(chunk))
        throw new TypeError(
          'The "buffer" argument must be an instance of ' +
          "Buffer, TypedArray, or DataView. Received " +
          nodeReceived(chunk));
      var internal = viewBrand.get(chunk);
      if (internal.buffer.constructor &&
          internal.buffer.constructor.name ===
            "SharedArrayBuffer")
        throw new TypeError(
          "The argument 'chunk' must not be backed by a " +
          "SharedArrayBuffer. Received " +
          formatViewForError(chunk));
      var byteLength = viewByteLen(internal);
      if (byteLength === 0 || viewOOB(internal))
        throw new TypeError(
          "Invalid state: chunk ArrayBuffer is zero-length " +
          "or detached");
      var transferred = transferArrayBuffer(internal.buffer);
      chunk = new Uint8ArrayCtor(transferred,
                                 internal.byteOffset, byteLength);
      if (state.pendingPullIntos.length &&
          state.pendingPullIntos[0].readerType === "default") {
        // Enqueue to a pending default (autoAllocate) read
        // delivers the whole chunk; the allocated
        // descriptor is discarded.
        var desc = state.pendingPullIntos.shift();
        invalidateByobRequest(state);
        desc.resolve({ value: chunk, done: false });
        readablePull(state.stream);
        return;
      }
      if (!state.pendingPullIntos.length && state.reader) {
        var reader0 = readerStateOf(state);
        if (reader0 && reader0.readRequests.length) {
          reader0.readRequests.shift()
            .resolve({ value: chunk, done: false });
          readablePull(state.stream);
          return;
        }
      }
      state.queue.push({ chunk: chunk, size: byteLength });
      state.queueSize += byteLength;
      processPullIntos(state);
      readablePull(state.stream);
      return;
    }
    if (state.reader) {
      var reader = readerStateOf(state);
      if (reader && reader.readRequests.length) {
        var req = reader.readRequests.shift();
        req.resolve({ value: chunk, done: false });
        readablePull(state.stream);
        return;
      }
    }
    var size = strategySize(state.strategy, chunk);
    state.queue.push({ chunk: chunk, size: size });
    state.queueSize += size;
    readablePull(state.stream);
  }
  function readablePull(stream) {
    var state = readableBrand.get(stream);
    if (!state || state.state !== "readable" ||
        !state.pullAlgorithm || !state.started ||
        state.closeRequested)
      return;
    var reader = readerStateOf(state);
    var shouldPull = state.queueSize < state.hwm ||
      state.pendingPullIntos.length > 0 ||
      (reader && reader.readRequests.length > 0);
    if (!shouldPull) return;
    if (state.pulling) { state.pullAgain = true; return; }
    state.pulling = true;
    var pullResult;
    try {
      pullResult = state.pullAlgorithm(state.controller);
    } catch (e) {
      pullResult = Promise.reject(e);
    }
    Promise.resolve(pullResult)
      .then(function () {
        state.pulling = false;
        if (state.pullAgain) {
          state.pullAgain = false;
          readablePull(stream);
        }
      }, function (e) {
        state.pulling = false;
        readableError(state, e);
      });
  }
  function ReadableStreamDefaultController() {
    throw new TypeError(
      "ReadableStreamDefaultController: illegal constructor");
  }
  var readableControllerProto = {};
  defGetter(readableControllerProto, "desiredSize", function () {
    var b = brand(readableControllerBrand, this,
      "ReadableStreamDefaultController.prototype.desiredSize");
    return readableDesiredSize(b.state);
  });
  defMethod(readableControllerProto, "enqueue", function (chunk) {
    var b = brand(readableControllerBrand, this,
      "ReadableStreamDefaultController.prototype.enqueue");
    readableEnqueue(b.state, chunk);
  });
  defMethod(readableControllerProto, "close", function () {
    var b = brand(readableControllerBrand, this,
      "ReadableStreamDefaultController.prototype.close");
    readableControllerClose(b.state);
  });
  defMethod(readableControllerProto, "error", function (error) {
    var b = brand(readableControllerBrand, this,
      "ReadableStreamDefaultController.prototype.error");
    readableError(b.state, error);
  });
  iface("ReadableStreamDefaultController",
        ReadableStreamDefaultController, readableControllerProto);
  // BYOB trio: real byte-stream implementation. Pull-into
  // descriptors (state.pendingPullIntos) back both BYOB
  // reads and default reads on autoAllocateChunkSize
  // streams; controller.byobRequest exposes the first
  // descriptor's remaining view. Enqueue fills descriptors
  // (splitting chunks, honouring min), respond /
  // respondWithNewView fill them in place.
  function ReadableByteStreamController() {
    throw new TypeError("ReadableByteStreamController: illegal constructor");
  }
  var byteControllerProto = {};
  ["close", "desiredSize", "enqueue", "error"].forEach(
    function (k) {
      var d = Object.getOwnPropertyDescriptor(
        readableControllerProto, k);
      if (d) Object.defineProperty(byteControllerProto, k, d);
    });
  defGetter(byteControllerProto, "byobRequest", function () {
    var b = brand(readableControllerBrand, this,
      "ReadableByteStreamController.prototype.byobRequest");
    var state = b.state;
    if (!state.isByte)
      throw new TypeError(
        "ReadableByteStreamController.prototype.byobRequest: " +
        "illegal invocation");
    if (!state.pendingPullIntos.length) return null;
    if (state.byobRequest) return state.byobRequest;
    var desc = state.pendingPullIntos[0];
    var request = Object.create(byobRequestProto);
    byobRequestBrand.set(request, {
      state: state, descriptor: desc, valid: true,
      view: new Uint8ArrayCtor(
        desc.buffer, desc.byteOffset + desc.bytesFilled,
        desc.byteLength - desc.bytesFilled)
    });
    state.byobRequest = request;
    return request;
  });
  iface("ReadableByteStreamController", ReadableByteStreamController,
        byteControllerProto);
  function makeReaderState(stream, state) {
    var closedResolve, closedReject;
    var closed = new Promise(function (resolve, reject) {
      closedResolve = resolve;
      closedReject = reject;
    });
    // Avoid unhandled rejection when nobody awaits .closed
    closed.catch(function () {});
    var readerState = {
      stream: stream, state: state, readRequests: [],
      closed: closed, closedResolve: closedResolve,
      closedReject: closedReject
    };
    if (state.state === "closed") closedResolve(undefined);
    if (state.state === "errored") closedReject(state.storedError);
    return readerState;
  }
  function readerRelease(readerObj, readerState) {
    var state = readerState.state;
    if (state.reader !== readerObj) return;
    var error = new TypeError("Invalid state: Releasing reader");
    readerState.readRequests.forEach(function (req) {
      req.reject(error);
    });
    readerState.readRequests = [];
    var descriptors = state.pendingPullIntos;
    state.pendingPullIntos = [];
    descriptors.forEach(function (desc) { desc.reject(error); });
    invalidateByobRequest(state);
    state.reader = null;
    readerState.closedReject(new TypeError("Reader was released"));
  }
  function ReadableStreamBYOBReader(stream) {
    requireNew(this, ReadableStreamBYOBReader,
               "ReadableStreamBYOBReader");
    var state = readableBrand.get(stream);
    if (!state)
      throw new TypeError(
        "ReadableStreamBYOBReader: argument is not a " +
        "ReadableStream");
    if (!state.isByte)
      throw new TypeError(
        "The argument 'stream' must be a byte stream. " +
        "Received ReadableStream { locked: " +
        (state.reader !== null) + ", state: '" + state.state +
        "', supportsBYOB: false }");
    if (state.reader)
      throw new TypeError("Invalid state: ReadableStream is locked");
    state.reader = this;
    byobReaderBrand.set(this, makeReaderState(stream, state));
  }
  var byobReaderProto = {};
  defGetter(byobReaderProto, "closed", function () {
    return brand(byobReaderBrand, this,
      "ReadableStreamBYOBReader.prototype.closed").closed;
  });
  defMethod(byobReaderProto, "read", function (view) {
    var options = arguments[1];
    var b = brand(byobReaderBrand, this,
      "ReadableStreamBYOBReader.prototype.read");
    var state = b.state;
    if (state.reader !== this)
      return Promise.reject(new TypeError("Reader is not attached"));
    if (!isTypedArray(view) && !dataViewBrand.has(view))
      return Promise.reject(new TypeError(
        'The "view" argument must be an instance of Buffer, ' +
        "TypedArray, or DataView. Received " +
        nodeReceived(view)));
    var internal = viewBrand.get(view);
    if (internal.buffer.constructor &&
        internal.buffer.constructor.name ===
          "SharedArrayBuffer")
      return Promise.reject(new TypeError(
        "The argument 'view' must not be backed by a " +
        "SharedArrayBuffer. Received " +
        formatViewForError(view)));
    var byteLength = viewByteLen(internal);
    if (byteLength === 0 || viewOOB(internal))
      return Promise.reject(new TypeError(
        "Invalid state: View or Viewed ArrayBuffer is " +
        "zero-length or detached"));
    var elementSize = internal.size;
    var viewLength = byteLength / elementSize;
    var min = 1;
    if (options !== undefined && options !== null) {
      if (typeof options !== "object" &&
          typeof options !== "function")
        return Promise.reject(new TypeError(
          'The "options" argument must be of type object. ' +
          "Received " + nodeReceived(options)));
      if (options.min !== undefined) {
        min = options.min;
        if (typeof min !== "number")
          return Promise.reject(new TypeError(
            'The "options.min" property must be of type ' +
            "number. Received " + nodeReceived(min)));
        if (!Number.isInteger(min))
          return Promise.reject(new TypeError(
            "The property 'options.min' must be an integer. " +
            "Received " + String(min)));
        if (min <= 0)
          return Promise.reject(new TypeError(
            "The property 'options.min' must be greater " +
            "than 0. Received " + String(min)));
        if (min > viewLength)
          return Promise.reject(new RangeError(
            'The value of "options.min" is out of range. ' +
            "It must be <= view.length. Received " +
            String(min)));
      }
    }
    state.disturbed = true;
    if (state.state === "errored")
      return Promise.reject(state.storedError);
    // The supplied view's buffer is transferred: the
    // original view detaches, the descriptor works on the
    // transferred buffer, and the result is a fresh view.
    var desc = {
      buffer: transferArrayBuffer(internal.buffer),
      byteOffset: internal.byteOffset,
      byteLength: byteLength,
      bytesFilled: 0,
      elementSize: elementSize,
      kind: internal.kind,
      ctor: internal.kind === "DataView" ? DataView
                                         : internal.ctor,
      minBytes: min * elementSize,
      readerType: "byob",
      resolve: null, reject: null
    };
    var promise = new Promise(function (resolve, reject) {
      desc.resolve = resolve;
      desc.reject = reject;
    });
    if ((state.state === "closed" || state.closeRequested) &&
        !state.queue.length && !state.pendingPullIntos.length) {
      desc.resolve({ value: descriptorView(desc, 0), done: true });
      return promise;
    }
    state.pendingPullIntos.push(desc);
    processPullIntos(state);
    readablePull(b.stream);
    return promise;
  });
  defMethod(byobReaderProto, "cancel", function (reason) {
    var b = brand(byobReaderBrand, this,
      "ReadableStreamBYOBReader.prototype.cancel");
    if (b.state.reader !== this)
      return Promise.reject(new TypeError("Reader is not attached"));
    return readableCancel(b.stream, reason);
  });
  defMethod(byobReaderProto, "releaseLock", function () {
    var b = brand(byobReaderBrand, this,
      "ReadableStreamBYOBReader.prototype.releaseLock");
    readerRelease(this, b);
  });
  iface("ReadableStreamBYOBReader", ReadableStreamBYOBReader,
        byobReaderProto);
  function ReadableStreamBYOBRequest() {
    throw new TypeError("ReadableStreamBYOBRequest: illegal constructor");
  }
  var byobRequestProto = {};
  defGetter(byobRequestProto, "view", function () {
    var b = brand(byobRequestBrand, this,
      "ReadableStreamBYOBRequest.prototype.view");
    return b.valid ? b.view : null;
  });
  function formatViewForError(view) {
    if (isTypedArray(view)) {
      var items = [];
      for (var i = 0; i < view.length && i < 10; i++)
        items.push(String(view[i]));
      return view.constructor.name + "(" + view.length +
        ") [ " + items.join(", ") +
        (view.length > 10 ? ", ..." : "") + " ]";
    }
    if (view && view.constructor) return view.constructor.name;
    return nodeReceived(view);
  }
  function byobRespond(b, bytesWritten) {
    var state = b.state, desc = b.descriptor;
    if (!b.valid ||
        state.pendingPullIntos[0] !== desc)
      throw new TypeError(
        "Invalid state: This BYOB request has been invalidated");
    if (bytesWritten === null || bytesWritten === undefined ||
        typeof bytesWritten === "object" ||
        typeof bytesWritten === "function" ||
        typeof bytesWritten === "symbol" ||
        typeof bytesWritten === "bigint" ||
        Number.isNaN(Number(bytesWritten)))
      throw new TypeError(
        "The argument 'bytesWritten' is invalid. Received " +
        String(bytesWritten));
    bytesWritten = Math.trunc(Number(bytesWritten));
    if (bytesWritten < 0)
      throw new RangeError(
        "Start offset " + bytesWritten +
        " is outside the bounds of the buffer");
    if (bytesWritten > desc.byteLength - desc.bytesFilled)
      throw new RangeError(
        "The argument 'bytesWritten' is invalid. Received " +
        String(bytesWritten));
    if (state.closeRequested || state.state === "closed") {
      if (bytesWritten !== 0)
        throw new TypeError(
          "The argument 'bytesWritten' is invalid. Received " +
          String(bytesWritten));
    } else if (bytesWritten === 0) {
      throw new TypeError(
        "The argument 'bytesWritten' is invalid. Received 0");
    }
    invalidateByobRequest(state);
    desc.bytesFilled += bytesWritten;
    if (state.closeRequested || state.state === "closed") {
      state.pendingPullIntos.shift();
      fulfillDescriptor(state, desc, true);
      if (!state.pendingPullIntos.length && !state.queue.length)
        readableClose(state);
      return;
    }
    if (desc.bytesFilled >= desc.minBytes) {
      state.pendingPullIntos.shift();
      fulfillDescriptor(state, desc, false);
      processPullIntos(state);
    }
    readablePull(state.stream);
  }
  defMethod(byobRequestProto, "respond", function (bytesWritten) {
    var b = brand(byobRequestBrand, this,
      "ReadableStreamBYOBRequest.prototype.respond");
    byobRespond(b, bytesWritten);
  });
  defMethod(byobRequestProto, "respondWithNewView", function (view) {
    var b = brand(byobRequestBrand, this,
      "ReadableStreamBYOBRequest.prototype.respondWithNewView");
    var desc = b.descriptor;
    var internal = (isTypedArray(view) || dataViewBrand.has(view))
      ? viewBrand.get(view) : null;
    if (!b.valid || !internal ||
        internal.buffer !== desc.buffer ||
        internal.byteOffset !==
          desc.byteOffset + desc.bytesFilled ||
        viewByteLen(internal) >
          desc.byteLength - desc.bytesFilled ||
        viewOOB(internal))
      throw new RangeError(
        "The argument 'view' is invalid. Received " +
        formatViewForError(view));
    byobRespond(b, viewByteLen(internal));
  });
  iface("ReadableStreamBYOBRequest", ReadableStreamBYOBRequest,
        byobRequestProto);

  function ReadableStreamDefaultReader(stream) {
    requireNew(this, ReadableStreamDefaultReader,
               "ReadableStreamDefaultReader");
    var state = readableBrand.get(stream);
    if (!state)
      throw new TypeError(
        "ReadableStreamDefaultReader: argument is not a ReadableStream");
    if (state.reader)
      throw new TypeError("Invalid state: ReadableStream is locked");
    state.reader = this;
    readableReaderBrand.set(this, makeReaderState(stream, state));
  }
  var readableReaderProto = {};
  defGetter(readableReaderProto, "closed", function () {
    return brand(readableReaderBrand, this,
      "ReadableStreamDefaultReader.prototype.closed").closed;
  });
  defMethod(readableReaderProto, "read", function () {
    var b = brand(readableReaderBrand, this,
      "ReadableStreamDefaultReader.prototype.read");
    if (b.state.reader !== this)
      return Promise.reject(new TypeError("Reader is not attached"));
    b.state.disturbed = true;
    if (b.state.queue.length) {
      var item = b.state.queue.shift();
      b.state.queueSize -= item.size;
      if (b.state.closeRequested && !b.state.queue.length &&
          !b.state.pendingPullIntos.length)
        readableClose(b.state);
      else
        readablePull(b.stream);
      return Promise.resolve({ value: item.chunk, done: false });
    }
    if (b.state.state === "closed")
      return Promise.resolve({ value: undefined, done: true });
    if (b.state.state === "errored")
      return Promise.reject(b.state.storedError);
    if (b.state.isByte && b.state.autoAllocateChunkSize > 0) {
      var desc = {
        buffer: new ArrayBuffer(b.state.autoAllocateChunkSize),
        byteOffset: 0,
        byteLength: b.state.autoAllocateChunkSize,
        bytesFilled: 0, elementSize: 1, kind: "Uint8Array",
        ctor: Uint8ArrayCtor, minBytes: 1,
        readerType: "default", resolve: null, reject: null
      };
      var allocated = new Promise(function (resolve, reject) {
        desc.resolve = resolve;
        desc.reject = reject;
      });
      b.state.pendingPullIntos.push(desc);
      readablePull(b.stream);
      return allocated;
    }
    var promise = new Promise(function (resolve, reject) {
      b.readRequests.push({ resolve: resolve, reject: reject });
    });
    readablePull(b.stream);
    return promise;
  });
  defMethod(readableReaderProto, "cancel", function (reason) {
    var b = brand(readableReaderBrand, this,
      "ReadableStreamDefaultReader.prototype.cancel");
    if (b.state.reader !== this)
      return Promise.reject(new TypeError("Reader is not attached"));
    return readableCancel(b.stream, reason);
  });
  defMethod(readableReaderProto, "releaseLock", function () {
    var b = brand(readableReaderBrand, this,
      "ReadableStreamDefaultReader.prototype.releaseLock");
    readerRelease(this, b);
  });
  iface("ReadableStreamDefaultReader", ReadableStreamDefaultReader,
        readableReaderProto);
  function readableCancel(stream, reason) {
    var state = readableBrand.get(stream);
    state.disturbed = true;
    if (state.state === "closed") return Promise.resolve(undefined);
    if (state.state === "errored")
      return Promise.reject(state.storedError);
    state.queue = [];
    state.queueSize = 0;
    var descriptors = state.pendingPullIntos;
    state.pendingPullIntos = [];
    descriptors.forEach(function (desc) {
      desc.resolve({ value: undefined, done: true });
    });
    readableClose(state);
    if (state.cancelAlgorithm) {
      return Promise.resolve()
        .then(function () { return state.cancelAlgorithm(reason); })
        .then(function () { return undefined; });
    }
    return Promise.resolve(undefined);
  }
  defMethod(readableProto, "getReader", function () {
    var options = arguments[0];
    var state = brand(readableBrand, this, "ReadableStream.prototype.getReader");
    if (options && options.mode === "byob")
      return new ReadableStreamBYOBReader(this);
    if (options && options.mode !== undefined)
      throw new TypeError(
        "The property 'options.mode' is invalid. Received " +
        (typeof options.mode === "string"
          ? "'" + options.mode + "'"
          : nodeReceived(options.mode)));
    return new ReadableStreamDefaultReader(this);
  });
  defMethod(readableProto, "cancel", function () {
    var reason = arguments[0];
    var state = brand(readableBrand, this, "ReadableStream.prototype.cancel");
    if (state.reader)
      return Promise.reject(new TypeError("Invalid state: ReadableStream is locked"));
    return readableCancel(this, reason);
  });
  defMethod(readableProto, "tee", function () {
    var state = brand(readableBrand, this, "ReadableStream.prototype.tee");
    if (state.reader) throw new TypeError("Invalid state: ReadableStream is locked");
    var stream = this;
    var reader = new ReadableStreamDefaultReader(this);
    var readerIsByob = false;
    var branch1, branch2;
    var cancelled = [false, false];
    var reading = false;
    function pullBranch() {
      if (reading) return;
      // A BYOB read pending on a branch sizes the source
      // read, so the other branch sees the same chunk
      // boundaries Node's tee produces.
      var demand = 0;
      if (state.isByte && branch1 && branch2) {
        [branch1, branch2].forEach(function (branch, i) {
          if (cancelled[i]) return;
          var bs = readableBrand.get(branch);
          if (bs.pendingPullIntos.length) {
            var d = bs.pendingPullIntos[0];
            demand = Math.max(demand,
              d.byteLength - d.bytesFilled);
          }
        });
      }
      var wantByob = demand > 0;
      if (wantByob !== readerIsByob) {
        reader.releaseLock();
        reader = wantByob
          ? new ReadableStreamBYOBReader(stream)
          : new ReadableStreamDefaultReader(stream);
        readerIsByob = wantByob;
      }
      reading = true;
      var readPromise = wantByob
        ? reader.read(new Uint8ArrayCtor(demand))
        : reader.read();
      readPromise.then(function (result) {
        reading = false;
        if (result.done) {
          if (!cancelled[0]) teeCloseBranch(branch1);
          if (!cancelled[1]) teeCloseBranch(branch2);
          return;
        }
        if (!cancelled[0]) {
          try {
            readableEnqueue(readableBrand.get(branch1),
              state.isByte ? new Uint8ArrayCtor(result.value)
                           : result.value);
          } catch (e) {}
        }
        if (!cancelled[1]) {
          try {
            readableEnqueue(readableBrand.get(branch2),
              state.isByte ? new Uint8ArrayCtor(result.value)
                           : result.value);
          } catch (e) {}
        }
      }, function (e) {
        reading = false;
        readableError(readableBrand.get(branch1), e);
        readableError(readableBrand.get(branch2), e);
      });
    }
    function teeCloseBranch(branch) {
      var branchState = readableBrand.get(branch);
      try { readableControllerClose(branchState); }
      catch (e) { return; }
      // A BYOB read pending on an empty branch resolves
      // done here; there is no user controller to
      // respond(0) on a tee branch.
      if (!branchState.queue.length &&
          branchState.pendingPullIntos.length)
        readableClose(branchState);
    }
    function makeBranch(index) {
      return new ReadableStream({
        type: state.isByte ? "bytes" : undefined,
        pull: pullBranch,
        cancel: function (reason) {
          cancelled[index] = true;
          if (cancelled[0] && cancelled[1])
            return reader.cancel(reason);
          return undefined;
        }
      });
    }
    branch1 = makeBranch(0);
    branch2 = makeBranch(1);
    return [branch1, branch2];
  });
  defMethod(readableProto, "pipeThrough", function (transform) {
    var options = arguments[1];
    brand(readableBrand, this, "ReadableStream.prototype.pipeThrough");
    if (!transform || !readableBrand.has(transform.readable) ||
        !writableBrand.has(transform.writable))
      throw new TypeError("pipeThrough: argument is not a transform stream");
    this.pipeTo(transform.writable, options).catch(function () {});
    return transform.readable;
  });
  defMethod(readableProto, "pipeTo", function (destination) {
    var options = arguments[1];
    var state = brand(readableBrand, this, "ReadableStream.prototype.pipeTo");
    if (!writableBrand.has(destination))
      return Promise.reject(
        new TypeError("pipeTo: destination is not a WritableStream"));
    if (state.reader)
      return Promise.reject(new TypeError("Invalid state: ReadableStream is locked"));
    var destState = writableBrand.get(destination);
    if (destState.writer)
      return Promise.reject(new TypeError("WritableStream is locked"));
    options = options || {};
    var reader = new ReadableStreamDefaultReader(this);
    var writer = new WritableStreamDefaultWriter(destination);
    var signal = options.signal;
    return new Promise(function (resolve, reject) {
      var settled = false;
      function finish(error) {
        if (settled) return;
        settled = true;
        try { reader.releaseLock(); } catch (e) {}
        try { writer.releaseLock(); } catch (e) {}
        if (error) reject(error);
        else resolve(undefined);
      }
      function onAbort() {
        var reason = signal.reason;
        var jobs = [];
        if (!options.preventAbort) jobs.push(writer.abort(reason));
        if (!options.preventCancel) jobs.push(reader.cancel(reason));
        Promise.all(jobs).then(function () { finish(reason); },
                               function () { finish(reason); });
      }
      if (signal) {
        if (signal.aborted) { onAbort(); return; }
        signal.addEventListener("abort", onAbort, { once: true });
      }
      (function pump() {
        reader.read().then(function (result) {
          if (settled) return;
          if (result.done) {
            if (options.preventClose) { finish(null); return; }
            writer.close().then(function () { finish(null); },
                                function (e) { finish(e); });
            return;
          }
          writer.write(result.value).then(pump, function (e) {
            if (!options.preventCancel) reader.cancel(e).catch(function () {});
            finish(e);
          });
        }, function (e) {
          if (!options.preventAbort) writer.abort(e).catch(function () {});
          finish(e);
        });
      })();
    });
  });
  var readableValues = function values() {
      var options = arguments[0];
      var reader = this.getReader();
      var iterator = {
        next: function () { return reader.read(); },
        return: function (value) {
          var cancel = options && options.preventCancel
            ? Promise.resolve(undefined)
            : reader.cancel(value);
          return cancel.then(function () {
            try { reader.releaseLock(); } catch (e) {}
            return { value: value, done: true };
          });
        }
      };
      iterator[Symbol.asyncIterator] = function () { return this; };
      return iterator;
  };
  defMethod(readableProto, "values", readableValues);
  Object.defineProperty(readableProto, Symbol.asyncIterator, {
    configurable: true, writable: true, value: readableValues
  });
  iface("ReadableStream", ReadableStream, readableProto);
  ReadableStream.from = function from(iterable) {
    var iterator = iterable[Symbol.iterator]();
    return new ReadableStream({
      pull: function (controller) {
        var result = iterator.next();
        if (result.done) controller.close();
        else controller.enqueue(result.value);
      },
      cancel: function () {
        if (iterator.return) iterator.return();
      }
    });
  };

  function WritableStream(underlyingSink, strategy) {
    requireNew(this, WritableStream, "WritableStream");
    underlyingSink = underlyingSink || {};
    var state = {
      state: "writable", // writable | closed | errored
      queue: [], queueSize: 0, writing: false,
      storedError: undefined, writer: null,
      writeAlgorithm: typeof underlyingSink.write === "function"
        ? function (chunk, c) { return underlyingSink.write(chunk, c); }
        : null,
      closeAlgorithm: typeof underlyingSink.close === "function"
        ? function () { return underlyingSink.close(); } : null,
      abortAlgorithm: typeof underlyingSink.abort === "function"
        ? function (r) { return underlyingSink.abort(r); } : null,
      hwm: strategyHWM(strategy, 1),
      strategy: strategy || null,
      controller: null, closeRequested: false,
      closePromise: null, closeResolve: null, closeReject: null
    };
    writableBrand.set(this, state);
    var controller = Object.create(writableControllerProto);
    writableControllerBrand.set(controller, { stream: this, state: state });
    state.controller = controller;
    if (typeof underlyingSink.start === "function") {
      Promise.resolve()
        .then(function () { return underlyingSink.start(controller); })
        .catch(function (e) { writableError(state, e); });
    }
  }
  var writableProto = {};
  defGetter(writableProto, "locked", function () {
    return brand(writableBrand, this, "WritableStream.prototype.locked")
      .writer !== null;
  });
  function writableDesiredSize(state) {
    if (state.state === "errored") return null;
    if (state.state === "closed") return 0;
    return state.hwm - state.queueSize;
  }
  function writableError(state, error) {
    if (state.state !== "writable") return;
    state.state = "errored";
    state.storedError = error;
    state.queue.forEach(function (item) {
      if (item.reject) item.reject(error);
    });
    state.queue = [];
    state.queueSize = 0;
    if (state.closeReject) state.closeReject(error);
    if (state.writer) {
      var writer = writableWriterBrand.get(state.writer);
      writer.closedReject(error);
      if (writer.readyReject) writer.readyReject(error);
    }
  }
  function writableProcess(stream) {
    var state = writableBrand.get(stream);
    if (state.writing || state.state !== "writable") return;
    var item = state.queue[0];
    if (!item) {
      if (state.closeRequested) writableFinishClose(stream);
      return;
    }
    state.writing = true;
    Promise.resolve()
      .then(function () {
        return state.writeAlgorithm
          ? state.writeAlgorithm(item.chunk, state.controller)
          : undefined;
      })
      .then(function () {
        state.writing = false;
        state.queue.shift();
        state.queueSize -= item.size;
        item.resolve(undefined);
        updateWriterReady(state);
        writableProcess(stream);
      }, function (e) {
        state.writing = false;
        writableError(state, e);
      });
  }
  function writableFinishClose(stream) {
    var state = writableBrand.get(stream);
    Promise.resolve()
      .then(function () {
        return state.closeAlgorithm ? state.closeAlgorithm() : undefined;
      })
      .then(function () {
        state.state = "closed";
        if (state.closeResolve) state.closeResolve(undefined);
        if (state.writer) {
          var writer = writableWriterBrand.get(state.writer);
          writer.closedResolve(undefined);
          if (writer.readyResolve) writer.readyResolve(undefined);
        }
      }, function (e) { writableError(state, e); });
  }
  function updateWriterReady(state) {
    if (!state.writer) return;
    var writer = writableWriterBrand.get(state.writer);
    if (writableDesiredSize(state) > 0 && writer.readyResolve) {
      var resolve = writer.readyResolve;
      writer.ready = Promise.resolve(undefined);
      writer.readyResolve = null;
      writer.readyReject = null;
      resolve(undefined);
    }
  }
  function WritableStreamDefaultController() {
    throw new TypeError(
      "WritableStreamDefaultController: illegal constructor");
  }
  var writableControllerProto = {};
  defGetter(writableControllerProto, "signal", function () {
    var b = brand(writableControllerBrand, this,
      "WritableStreamDefaultController.prototype.signal");
    if (!b.signal) b.signal = makeAbortSignal();
    return b.signal;
  });
  defMethod(writableControllerProto, "error", function (error) {
    var b = brand(writableControllerBrand, this,
      "WritableStreamDefaultController.prototype.error");
    writableError(b.state, error);
  });
  iface("WritableStreamDefaultController",
        WritableStreamDefaultController, writableControllerProto);

  function WritableStreamDefaultWriter(stream) {
    requireNew(this, WritableStreamDefaultWriter,
               "WritableStreamDefaultWriter");
    var state = writableBrand.get(stream);
    if (!state)
      throw new TypeError(
        "WritableStreamDefaultWriter: argument is not a WritableStream");
    if (state.writer)
      throw new TypeError("WritableStream is locked");
    state.writer = this;
    var closedResolve, closedReject;
    var closed = new Promise(function (resolve, reject) {
      closedResolve = resolve;
      closedReject = reject;
    });
    closed.catch(function () {});
    var ready = Promise.resolve(undefined);
    var readyResolve = null, readyReject = null;
    if (state.state === "writable" && writableDesiredSize(state) <= 0) {
      ready = new Promise(function (resolve, reject) {
        readyResolve = resolve;
        readyReject = reject;
      });
      ready.catch(function () {});
    }
    writableWriterBrand.set(this, {
      stream: stream, state: state, closed: closed,
      closedResolve: closedResolve, closedReject: closedReject,
      ready: ready, readyResolve: readyResolve, readyReject: readyReject
    });
    if (state.state === "closed") closedResolve(undefined);
    if (state.state === "errored") {
      closedReject(state.storedError);
      if (readyReject) readyReject(state.storedError);
    }
  }
  var writableWriterProto = {};
  defGetter(writableWriterProto, "closed", function () {
    return brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.closed").closed;
  });
  defGetter(writableWriterProto, "ready", function () {
    return brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.ready").ready;
  });
  defGetter(writableWriterProto, "desiredSize", function () {
    var b = brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.desiredSize");
    if (b.state.writer !== this) return null;
    return writableDesiredSize(b.state);
  });
  defMethod(writableWriterProto, "write", function (chunk) {
    var b = brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.write");
    if (b.state.writer !== this)
      return Promise.reject(new TypeError("Writer is not attached"));
    if (b.state.state === "errored")
      return Promise.reject(b.state.storedError);
    if (b.state.state === "closed" || b.state.closeRequested)
      return Promise.reject(new TypeError("WritableStream is closed"));
    var size;
    try { size = strategySize(b.state.strategy, chunk); }
    catch (e) {
      writableError(b.state, e);
      return Promise.reject(e);
    }
    var promise = new Promise(function (resolve, reject) {
      b.state.queue.push({ chunk: chunk, size: size,
                           resolve: resolve, reject: reject });
    });
    b.state.queueSize += size;
    if (writableDesiredSize(b.state) <= 0 && !b.readyResolve) {
      b.ready = new Promise(function (resolve, reject) {
        b.readyResolve = resolve;
        b.readyReject = reject;
      });
      b.ready.catch(function () {});
    }
    writableProcess(b.stream);
    return promise;
  });
  defMethod(writableWriterProto, "close", function () {
    var b = brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.close");
    if (b.state.writer !== this)
      return Promise.reject(new TypeError("Writer is not attached"));
    return writableClose(b.stream);
  });
  defMethod(writableWriterProto, "abort", function (reason) {
    var b = brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.abort");
    if (b.state.writer !== this)
      return Promise.reject(new TypeError("Writer is not attached"));
    return writableAbort(b.stream, reason);
  });
  defMethod(writableWriterProto, "releaseLock", function () {
    var b = brand(writableWriterBrand, this,
      "WritableStreamDefaultWriter.prototype.releaseLock");
    if (b.state.writer !== this) return;
    b.state.writer = null;
    b.closedReject(new TypeError("Writer was released"));
    if (b.readyReject) b.readyReject(new TypeError("Writer was released"));
  });
  iface("WritableStreamDefaultWriter", WritableStreamDefaultWriter,
        writableWriterProto);
  function writableClose(stream) {
    var state = writableBrand.get(stream);
    if (state.state === "closed") return Promise.resolve(undefined);
    if (state.state === "errored")
      return Promise.reject(state.storedError);
    if (!state.closePromise) {
      state.closeRequested = true;
      state.closePromise = new Promise(function (resolve, reject) {
        state.closeResolve = resolve;
        state.closeReject = reject;
      });
      writableProcess(stream);
    }
    return state.closePromise;
  }
  function writableAbort(stream, reason) {
    var state = writableBrand.get(stream);
    if (state.state === "closed") return Promise.resolve(undefined);
    if (state.state === "errored") return Promise.resolve(undefined);
    var controllerBrand = writableControllerBrand.get(state.controller);
    if (controllerBrand.signal)
      abortSignalFire(controllerBrand.signal, reason);
    writableError(state,
      reason === undefined
        ? new DOMException("WritableStream aborted", "AbortError")
        : reason);
    if (state.abortAlgorithm) {
      return Promise.resolve()
        .then(function () { return state.abortAlgorithm(reason); })
        .then(function () { return undefined; });
    }
    return Promise.resolve(undefined);
  }
  defMethod(writableProto, "getWriter", function () {
    brand(writableBrand, this, "WritableStream.prototype.getWriter");
    return new WritableStreamDefaultWriter(this);
  });
  defMethod(writableProto, "close", function () {
    var state = brand(writableBrand, this, "WritableStream.prototype.close");
    if (state.writer)
      return Promise.reject(new TypeError("WritableStream is locked"));
    return writableClose(this);
  });
  defMethod(writableProto, "abort", function () {
    var reason = arguments[0];
    var state = brand(writableBrand, this, "WritableStream.prototype.abort");
    if (state.writer)
      return Promise.reject(new TypeError("WritableStream is locked"));
    return writableAbort(this, reason);
  });
  iface("WritableStream", WritableStream, writableProto);

  function TransformStream(transformer, writableStrategy, readableStrategy) {
    requireNew(this, TransformStream, "TransformStream");
    transformer = transformer || {};
    var state = {
      transformAlgorithm: typeof transformer.transform === "function"
        ? function (chunk, c) { return transformer.transform(chunk, c); }
        : function (chunk, c) { c.enqueue(chunk); },
      flushAlgorithm: typeof transformer.flush === "function"
        ? function (c) { return transformer.flush(c); } : null,
      readable: null, writable: null, controller: null
    };
    transformBrand.set(this, state);
    var controller = Object.create(transformControllerProto);
    transformControllerBrand.set(controller, { stream: this, state: state });
    state.controller = controller;
    var readable = new ReadableStream({
      start: function (c) { state.readableController = c; }
    }, readableStrategy || new CountQueuingStrategy({ highWaterMark: 1 }));
    state.readable = readable;
    var writable = new WritableStream({
      write: function (chunk) {
        return Promise.resolve()
          .then(function () {
            return state.transformAlgorithm(chunk, controller);
          })
          .catch(function (e) {
            readableError(readableBrand.get(readable), e);
            throw e;
          });
      },
      close: function () {
        var finish = function () {
          var rs = readableBrand.get(readable);
          if (rs.state === "readable" && !rs.closeRequested) {
            rs.closeRequested = true;
            if (!rs.queue.length) readableClose(rs);
          }
        };
        if (state.flushAlgorithm) {
          return Promise.resolve()
            .then(function () { return state.flushAlgorithm(controller); })
            .then(finish)
            .catch(function (e) {
              readableError(readableBrand.get(readable), e);
              throw e;
            });
        }
        finish();
        return undefined;
      },
      abort: function (reason) {
        readableError(readableBrand.get(readable), reason);
      }
    }, writableStrategy || new CountQueuingStrategy({ highWaterMark: 1 }));
    state.writable = writable;
    if (typeof transformer.start === "function") {
      Promise.resolve()
        .then(function () { return transformer.start(controller); })
        .catch(function (e) {
          readableError(readableBrand.get(readable), e);
          writableError(writableBrand.get(writable), e);
        });
    }
  }
  var transformProto = {};
  defGetter(transformProto, "readable", function () {
    return brand(transformBrand, this,
      "TransformStream.prototype.readable").readable;
  });
  defGetter(transformProto, "writable", function () {
    return brand(transformBrand, this,
      "TransformStream.prototype.writable").writable;
  });
  iface("TransformStream", TransformStream, transformProto);
  function TransformStreamDefaultController() {
    throw new TypeError(
      "TransformStreamDefaultController: illegal constructor");
  }
  var transformControllerProto = {};
  defGetter(transformControllerProto, "desiredSize", function () {
    var b = brand(transformControllerBrand, this,
      "TransformStreamDefaultController.prototype.desiredSize");
    return readableDesiredSize(readableBrand.get(b.state.readable));
  });
  defMethod(transformControllerProto, "enqueue", function (chunk) {
    var b = brand(transformControllerBrand, this,
      "TransformStreamDefaultController.prototype.enqueue");
    readableEnqueue(readableBrand.get(b.state.readable), chunk);
  });
  defMethod(transformControllerProto, "error", function (error) {
    var b = brand(transformControllerBrand, this,
      "TransformStreamDefaultController.prototype.error");
    readableError(readableBrand.get(b.state.readable), error);
    writableError(writableBrand.get(b.state.writable), error);
  });
  defMethod(transformControllerProto, "terminate", function () {
    var b = brand(transformControllerBrand, this,
      "TransformStreamDefaultController.prototype.terminate");
    var rs = readableBrand.get(b.state.readable);
    if (rs.state === "readable") {
      rs.closeRequested = true;
      if (!rs.queue.length) readableClose(rs);
    }
    writableError(writableBrand.get(b.state.writable),
      new DOMException("TransformStream terminated", "AbortError"));
  });
  iface("TransformStreamDefaultController",
        TransformStreamDefaultController, transformControllerProto);

  // ---- CompressionStream / DecompressionStream ----
  // Buffered whole-stream through host zlib (not incremental);
  // output bytes are identical, chunk boundaries are not.
  var COMPRESSION_FORMATS = { "gzip": 0, "deflate": 1, "deflate-raw": 2 };
  function makeCompressionStream(decompress) {
    var name = decompress ? "DecompressionStream" : "CompressionStream";
    function Ctor(format) {
      requireNew(this, Ctor, name);
      format = String(format);
      if (!(format in COMPRESSION_FORMATS))
        throw new TypeError("Failed to construct '" + name +
          "': 1st argument '" + format +
          "' is not a valid enum value of type " +
          "CompressionFormat.");
      var fmt = COMPRESSION_FORMATS[format];
      var chunks = [];
      var inner = new TransformStream({
        transform: function (chunk) {
          chunks.push(toBytes(chunk, name + " chunk"));
        },
        flush: function (controller) {
          var all = [];
          chunks.forEach(function (c) { all = all.concat(c); });
          var result = host(decompress ? 9007 : 9006, fmt,
            bytesToB64(all), "", true);
          if (result === null || result === undefined)
            throw new TypeError(name + ": " +
              (decompress ? "invalid compressed data" : "compression failed"));
          var bytes = b64ToBytes(result);
          if (bytes.length) controller.enqueue(new Uint8ArrayCtor(bytes));
        }
      });
      transformBrand.set(this, transformBrand.get(inner));
    }
    var proto = Object.create(transformProto);
    ["readable", "writable"].forEach(function (prop) {
      var d = Object.getOwnPropertyDescriptor(transformProto, prop);
      if (d) Object.defineProperty(proto, prop, d);
    });
    iface(name, Ctor, proto);
    Object.setPrototypeOf(Ctor, TransformStream);
    return Ctor;
  }
  var CompressionStream = makeCompressionStream(false);
  var DecompressionStream = makeCompressionStream(true);

  // ---- TextEncoderStream / TextDecoderStream ----
  function TextEncoderStream() {
    requireNew(this, TextEncoderStream, "TextEncoderStream");
    var encoder = new TextEncoder();
    var inner = new TransformStream({
      transform: function (chunk, controller) {
        var bytes = encoder.encode(String(chunk));
        if (bytes.length) controller.enqueue(bytes);
      }
    });
    transformBrand.set(this, transformBrand.get(inner));
  }
  var textEncoderStreamProto = Object.create(transformProto);
  defGetter(textEncoderStreamProto, "encoding", function () {
    return "utf-8";
  });
  iface("TextEncoderStream", TextEncoderStream, textEncoderStreamProto);
  Object.setPrototypeOf(TextEncoderStream, TransformStream);
  function TextDecoderStream(label, options) {
    requireNew(this, TextDecoderStream, "TextDecoderStream");
    var decoder = new TextDecoder(label, options);
    var inner = new TransformStream({
      transform: function (chunk, controller) {
        var text = decoder.decode(chunk, { stream: true });
        if (text) controller.enqueue(text);
      },
      flush: function (controller) {
        var text = decoder.decode();
        if (text) controller.enqueue(text);
      }
    });
    transformBrand.set(this, transformBrand.get(inner));
    textDecoderStreamBrand.set(this, decoder);
  }
  var textDecoderStreamBrand = new WeakMap();
  var textDecoderStreamProto = Object.create(transformProto);
  ["encoding", "fatal", "ignoreBOM"].forEach(function (p) {
    defGetter(textDecoderStreamProto, p, function () {
      var decoder = textDecoderStreamBrand.get(this);
      if (!decoder)
        throw new TypeError("TextDecoderStream: illegal invocation");
      return decoder[p];
    });
  });
  iface("TextDecoderStream", TextDecoderStream, textDecoderStreamProto);
  Object.setPrototypeOf(TextDecoderStream, TransformStream);


  // ---- Iterator helpers (ES2025) ----
  // All engine iterators share one prototype (Array/Map/Set/
  // String/RegExp/generator chains pass through it), so the
  // helpers live there once, as %IteratorPrototype% does.
  var iteratorProto = Object.getPrototypeOf([].values());
  function Iterator() {
    if (!new.target)
      throw new TypeError(
        "Constructor Iterator requires 'new'");
    if (new.target === Iterator)
      throw new TypeError(
        "Abstract class Iterator not directly constructable");
  }
  function iterCheck(self, name) {
    if (!self || (typeof self !== "object" &&
        typeof self !== "function") ||
        typeof self.next !== "function")
      throw new TypeError(
        "Iterator.prototype." + name +
        " called on incompatible receiver");
  }
  function iterClose(it) {
    try {
      if (it && typeof it.return === "function") it.return();
    } catch (e) {}
  }
  function wrapIterator(nextFn, closeFn) {
    var o = Object.create(iteratorProto);
    var done = false;
    o.next = function () {
      if (done) return { value: undefined, done: true };
      var r = nextFn();
      if (r.done) done = true;
      return r;
    };
    o.return = function (v) {
      if (!done) { done = true; if (closeFn) closeFn(); }
      return { value: v, done: true };
    };
    return o;
  }
  function helperFn(self, fn, name) {
    iterCheck(self, name);
    if (typeof fn !== "function")
      throw new TypeError(
        (typeof fn === "number" ? "number " : "") +
        String(fn) + " is not a function");
  }
  defMethod(iteratorProto, "map", function (fn) {
    helperFn(this, fn, "map");
    var it = this, i = 0;
    return wrapIterator(function () {
      var r = it.next();
      if (r.done) return r;
      return { value: fn(r.value, i++), done: false };
    }, function () { iterClose(it); });
  });
  defMethod(iteratorProto, "filter", function (fn) {
    helperFn(this, fn, "filter");
    var it = this, i = 0;
    return wrapIterator(function () {
      for (;;) {
        var r = it.next();
        if (r.done) return r;
        if (fn(r.value, i++)) return r;
      }
    }, function () { iterClose(it); });
  });
  defMethod(iteratorProto, "take", function (limit) {
    iterCheck(this, "take");
    var n = Number(limit);
    if (Number.isNaN(n))
      throw new RangeError("NaN must be positive");
    n = Math.trunc(n);
    if (n < 0) throw new RangeError(n + " must be positive");
    var it = this, left = n;
    return wrapIterator(function () {
      if (left <= 0) { iterClose(it);
        return { value: undefined, done: true }; }
      left--;
      var r = it.next();
      if (r.done) left = 0;
      return r;
    }, function () { iterClose(it); });
  });
  defMethod(iteratorProto, "drop", function (limit) {
    iterCheck(this, "drop");
    var n = Number(limit);
    if (Number.isNaN(n))
      throw new RangeError("NaN must be positive");
    n = Math.trunc(n);
    if (n < 0) throw new RangeError(n + " must be positive");
    var it = this, skipped = false;
    return wrapIterator(function () {
      if (!skipped) {
        skipped = true;
        for (var i = 0; i < n; i++) {
          if (it.next().done)
            return { value: undefined, done: true };
        }
      }
      return it.next();
    }, function () { iterClose(it); });
  });
  defMethod(iteratorProto, "flatMap", function (fn) {
    helperFn(this, fn, "flatMap");
    var it = this, i = 0, inner = null;
    return wrapIterator(function () {
      for (;;) {
        if (inner) {
          var r = inner.next();
          if (!r.done) return r;
          inner = null;
        }
        var outer = it.next();
        if (outer.done) return outer;
        var mapped = fn(outer.value, i++);
        if (!mapped || (typeof mapped !== "object" &&
            typeof mapped !== "function"))
          throw new TypeError(
            "Iterator.prototype.flatMap: mapped value " +
            "is not an object");
        inner = typeof mapped.next === "function" ? mapped
          : mapped[Symbol.iterator]();
      }
    }, function () { iterClose(inner); iterClose(it); });
  });
  defMethod(iteratorProto, "toArray", function () {
    iterCheck(this, "toArray");
    var out = [];
    for (;;) {
      var r = this.next();
      if (r.done) return out;
      out.push(r.value);
    }
  });
  defMethod(iteratorProto, "forEach", function (fn) {
    helperFn(this, fn, "forEach");
    var i = 0;
    for (;;) {
      var r = this.next();
      if (r.done) return undefined;
      fn(r.value, i++);
    }
  });
  defMethod(iteratorProto, "some", function (fn) {
    helperFn(this, fn, "some");
    var i = 0;
    for (;;) {
      var r = this.next();
      if (r.done) return false;
      if (fn(r.value, i++)) { iterClose(this); return true; }
    }
  });
  defMethod(iteratorProto, "every", function (fn) {
    helperFn(this, fn, "every");
    var i = 0;
    for (;;) {
      var r = this.next();
      if (r.done) return true;
      if (!fn(r.value, i++)) { iterClose(this); return false; }
    }
  });
  defMethod(iteratorProto, "find", function (fn) {
    helperFn(this, fn, "find");
    var i = 0;
    for (;;) {
      var r = this.next();
      if (r.done) return undefined;
      if (fn(r.value, i++)) { iterClose(this); return r.value; }
    }
  });
  defMethod(iteratorProto, "reduce", function (fn) {
    helperFn(this, fn, "reduce");
    var i = 0, acc;
    if (arguments.length > 1) {
      acc = arguments[1];
    } else {
      var first = this.next();
      if (first.done)
        throw new TypeError(
          "Reduce of a done iterator with no initial value");
      acc = first.value;
      i = 1;
    }
    for (;;) {
      var r = this.next();
      if (r.done) return acc;
      acc = fn(acc, r.value, i++);
    }
  });
  if (!iteratorProto[Symbol.iterator]) {
    defMethod(iteratorProto, Symbol.iterator, function () {
      return this;
    });
  }
  // Symbol.toStringTag accessor (spec): returns "Iterator"
  // for the prototype itself / plain iterators; engine
  // iterator kinds carry their own tag and win over this.
  try {
    Object.defineProperty(iteratorProto, Symbol.toStringTag, {
      get: function () { return "Iterator"; },
      set: function (v) {
        Object.defineProperty(this, Symbol.toStringTag, {
          value: v, writable: true, enumerable: false,
          configurable: true
        });
      },
      enumerable: false, configurable: true
    });
  } catch (e) {}
  Object.defineProperty(Iterator, "prototype", {
    value: iteratorProto, writable: false,
    enumerable: false, configurable: false
  });
  try {
    Object.defineProperty(iteratorProto, "constructor", {
      value: Iterator, writable: true, configurable: true,
      enumerable: false
    });
  } catch (e) {}
  defMethod(Iterator, "from", function (obj) {
    if (!obj || (typeof obj !== "object" &&
        typeof obj !== "function"))
      throw new TypeError(
        "Iterator.from called on non-object");
    var it;
    if (typeof obj.next === "function") {
      it = obj;
    } else if (typeof obj[Symbol.iterator] === "function") {
      it = obj[Symbol.iterator]();
    } else {
      throw new TypeError(
        "Iterator.from called on non-iterable");
    }
    if (Object.getPrototypeOf(it) === iteratorProto ||
        it instanceof Iterator)
      return it;
    // Wrap foreign iterators so helpers chain off them.
    return wrapIterator(function () { return it.next(); },
      function () { iterClose(it); });
  });
  defGlobal("Iterator", Iterator, false);


  // ---- Explicit resource management ----
  // `using` / `await using` declarations compile to a hidden
  // resource stack per scope: __tokUsingAdd validates the
  // value and captures its dispose method at registration
  // (before the binding is initialised, so a dispose getter
  // still sees the binding in TDZ), and the dispose helpers
  // run the stack in reverse order at scope exit, aggregating
  // errors into SuppressedError chains exactly as
  // DisposeResources does. Async disposal yields a microtask
  // iff an `await using` registration actually executed
  // (even for null, which adds no entry); a scope where only
  // plain `using` resources registered -- or none did, e.g.
  // break before the declaration -- disposes synchronously
  // and the async helpers return undefined so the compiler
  // skips the await. Registration that throws does not set
  // the flag.
  // Entries are [method, value, awaitResult]: awaitResult is
  // true for `await using` resources (including the sync
  // Symbol.dispose fallback, whose result is awaited) and
  // false for plain `using` resources in a mixed block.
  function usingGetMethod(value, isAsync) {
    if (value === null || value === undefined) return null;
    if (typeof value !== "object" &&
        typeof value !== "function")
      throw new TypeError(
        "An object is expected with `using` declarations");
    var method;
    if (isAsync) {
      method = value[Symbol.asyncDispose];
      if (method === undefined || method === null) {
        method = value[Symbol.dispose];
        if (typeof method !== "function")
          throw new TypeError(
            "Symbol(Symbol.dispose) is not a function");
        return [method, value, true];
      }
      if (typeof method !== "function")
        throw new TypeError(
          "Symbol(Symbol.asyncDispose) is not a function");
      return [method, value, true];
    }
    method = value[Symbol.dispose];
    if (typeof method !== "function")
      throw new TypeError(
        "Symbol(Symbol.dispose) is not a function");
    return [method, value, false];
  }
  function usingDisposeSync(stack, hasExc, exc) {
    var list = stack.list;
    stack.list = [];
    stack.asyncSeen = false;
    var thrown = exc, hasThrown = hasExc;
    for (var i = list.length - 1; i >= 0; i--) {
      try { list[i][0].call(list[i][1]); }
      catch (e) {
        thrown = hasThrown
          ? new SuppressedError(e, thrown) : e;
        hasThrown = true;
      }
    }
    if (hasThrown) throw thrown;
    return undefined;
  }
  function usingDisposeAsync(stack, hasExc, exc) {
    var needAsync = stack.asyncSeen;
    stack.asyncSeen = false;
    if (!needAsync) return usingDisposeSync(stack, hasExc, exc);
    var list = stack.list;
    stack.list = [];
    return (async function () {
      var thrown = exc, hasThrown = hasExc;
      for (var i = list.length - 1; i >= 0; i--) {
        try {
          var r = list[i][0].call(list[i][1]);
          if (list[i][2]) await r;
        } catch (e) {
          thrown = hasThrown
            ? new SuppressedError(e, thrown) : e;
          hasThrown = true;
        }
      }
      // Caught path: resolve to the error the compiler must
      // throw (the original, or the SuppressedError chain).
      if (hasExc) return thrown;
      if (hasThrown) throw thrown;
      return undefined;
    })();
  }
  [["__tokUsingStack", function () { return { list: [], asyncSeen: false }; }],
   ["__tokUsingAdd", function (stack, value, isAsync) {
      var entry = usingGetMethod(value, isAsync);
      if (isAsync) stack.asyncSeen = true;
      if (entry) stack.list.push(entry);
      return value;
    }],
   ["__tokUsingDispose", function (stack) {
      return usingDisposeSync(stack, false, undefined);
    }],
   ["__tokUsingCaught", function (stack, exc) {
      return usingDisposeSync(stack, true, exc);
    }],
   ["__tokUsingDisposeAsync", function (stack) {
      return usingDisposeAsync(stack, false, undefined);
    }],
   ["__tokUsingCaughtAsync", function (stack, exc) {
      return usingDisposeAsync(stack, true, exc);
    }]].forEach(function (pair) {
    Object.defineProperty(globalThis, pair[0], {
      value: pair[1], writable: false, configurable: false,
      enumerable: false
    });
  });

  // ---- DisposableStack / AsyncDisposableStack ----
  function makeDisposableStack(async) {
    var state = new WeakMap();
    var name = async ? "AsyncDisposableStack" : "DisposableStack";
    function Stack() {
      if (!new.target)
        throw new TypeError(
          "Constructor " + name + " requires 'new'");
      state.set(this, { disposed: false, stack: [] });
    }
    function st(self, method) {
      var v = state.get(self);
      if (!v)
        throw new TypeError(name + ".prototype." + method +
          " called on incompatible receiver");
      return v;
    }
    function live(self, method) {
      var v = st(self, method);
      if (v.disposed)
        throw new ReferenceError("Cannot call " + name +
          ".prototype." + method +
          " on an already-disposed " + name);
      return v;
    }
    defMethod(Stack.prototype, "use", function (value) {
      var v = live(this, "use");
      var entry = usingGetMethod(value, async);
      if (entry) {
        var method = entry[0];
        v.stack.push(function () {
          return method.call(value);
        });
      }
      return value;
    });
    if (async) {
      defMethod(Stack.prototype, "disposeAsync", function () {
        var v;
        try { v = st(this, "disposeAsync"); }
        catch (e) { return Promise.reject(e); }
        if (v.disposed) return Promise.resolve(undefined);
        v.disposed = true;
        var stack = v.stack;
        v.stack = [];
        if (!stack.length)
          return Promise.resolve(undefined);
        return (async function () {
          var thrown, hasThrown = false;
          for (var i = stack.length - 1; i >= 0; i--) {
            try { await stack[i](); }
            catch (e) {
              thrown = hasThrown
                ? new SuppressedError(e, thrown) : e;
              hasThrown = true;
            }
          }
          if (hasThrown) throw thrown;
          return undefined;
        })();
      });
      defMethod(Stack.prototype, Symbol.asyncDispose, function () {
        return this.disposeAsync();
      });
    } else {
      defMethod(Stack.prototype, "dispose", function () {
        var v = st(this, "dispose");
        if (v.disposed) return undefined;
        v.disposed = true;
        var stack = v.stack;
        v.stack = [];
        var thrown, hasThrown = false;
        for (var i = stack.length - 1; i >= 0; i--) {
          try { stack[i](); }
          catch (e) {
            thrown = hasThrown
              ? new SuppressedError(e, thrown) : e;
            hasThrown = true;
          }
        }
        if (hasThrown) throw thrown;
        return undefined;
      });
      defMethod(Stack.prototype, Symbol.dispose, function () {
        return this.dispose();
      });
    }
    defMethod(Stack.prototype, "adopt", function (value, fn) {
      var v = live(this, "adopt");
      if (typeof fn !== "function")
        throw new TypeError(String(fn) + " is not a function");
      v.stack.push(function () { return fn(value); });
      return value;
    });
    defMethod(Stack.prototype, "defer", function (fn) {
      var v = live(this, "defer");
      if (typeof fn !== "function")
        throw new TypeError(String(fn) + " is not a function");
      v.stack.push(function () { return fn(); });
      return undefined;
    });
    defMethod(Stack.prototype, "move", function () {
      var v = live(this, "move");
      var out = new Stack();
      state.get(out).stack = v.stack;
      v.stack = [];
      v.disposed = true;
      return out;
    });
    defGetter(Stack.prototype, "disposed", function () {
      return st(this, "disposed").disposed;
    });
    try {
      Object.defineProperty(Stack.prototype, Symbol.toStringTag, {
        value: name, writable: false, configurable: true,
        enumerable: false
      });
    } catch (e) {}
    try {
      Object.defineProperty(Stack, "name",
        { value: name, configurable: true });
    } catch (e) {}
    Object.defineProperty(Stack, "prototype", {
      value: Stack.prototype, writable: false,
      enumerable: false, configurable: false
    });
    defGlobal(name, Stack, false);
    return Stack;
  }
  makeDisposableStack(false);
  makeDisposableStack(true);


  // ---- SharedArrayBuffer + Atomics (single-realm) ----
  // Honest limit: tok-js realms do not share memory across
  // workers and crossOriginIsolated is false, so this SAB is
  // an ArrayBuffer that typed arrays/atomics accept; the
  // atomic operations themselves are exact single-threaded.
  function SharedArrayBuffer(length, options) {
    if (!new.target)
      throw new TypeError(
        "Constructor SharedArrayBuffer requires 'new'");
    var max = options && options.maxByteLength !== undefined
      ? Number(options.maxByteLength) : undefined;
    var buf = max !== undefined
      ? new ArrayBuffer(length, { maxByteLength: max })
      : new ArrayBuffer(length);
    Object.setPrototypeOf(buf, SharedArrayBuffer.prototype);
    return buf;
  }
  // SAB is NOT an ArrayBuffer subclass in spec, so its
  // prototype delegates to the ArrayBuffer accessors by hand.
  Object.defineProperty(SharedArrayBuffer, "prototype", {
    value: Object.create(Object.prototype), writable: false,
    enumerable: false, configurable: false
  });
  Object.defineProperty(SharedArrayBuffer.prototype, "constructor",
    { value: SharedArrayBuffer, writable: true,
      enumerable: false, configurable: true });
  Object.defineProperty(SharedArrayBuffer, "length",
    { value: 1, configurable: true });
  ["byteLength", "maxByteLength"].forEach(function (prop) {
    var desc = Object.getOwnPropertyDescriptor(
      ArrayBuffer.prototype, prop);
    if (desc && desc.get)
      defGetter(SharedArrayBuffer.prototype, prop, desc.get);
  });
  defGetter(SharedArrayBuffer.prototype, "growable", function () {
    var desc = Object.getOwnPropertyDescriptor(
      ArrayBuffer.prototype, "resizable");
    return desc && desc.get ? desc.get.call(this) : false;
  });
  defMethod(SharedArrayBuffer.prototype, "grow", function (n) {
    return ArrayBuffer.prototype.resize.call(this, n);
  });
  defMethod(SharedArrayBuffer.prototype, "slice",
    function (begin, end) {
      var out = ArrayBuffer.prototype.slice.call(this, begin, end);
      Object.setPrototypeOf(out, SharedArrayBuffer.prototype);
      return out;
    });
  try {
    Object.defineProperty(SharedArrayBuffer.prototype,
      Symbol.toStringTag, {
        value: "SharedArrayBuffer", writable: false,
        configurable: true, enumerable: false
      });
  } catch (e) {}
  defSpecies(SharedArrayBuffer);
  defGlobal("SharedArrayBuffer", SharedArrayBuffer, false);

  var Atomics = {};
  var atomicKinds = ["Int8Array", "Uint8Array", "Int16Array",
    "Uint16Array", "Int32Array", "Uint32Array",
    "BigInt64Array", "BigUint64Array"];
  function atomicCheck(ta, index, waitable) {
    var kind = ta && ta.constructor && ta.constructor.name;
    if (atomicKinds.indexOf(kind) < 0)
      throw new TypeError(Object.prototype.toString.call(ta) +
        " is not an integer typed array.");
    if (waitable && kind !== "Int32Array" &&
        kind !== "BigInt64Array")
      throw new TypeError(Object.prototype.toString.call(ta) +
        " is not an Int32Array or BigInt64Array.");
    var i = Number(index);
    i = Number.isNaN(i) ? 0 : Math.trunc(i);
    if (i < 0 || i >= ta.length)
      throw new RangeError("Invalid atomic access index");
    return i;
  }
  function atomicOp(name, fn) {
    defMethod(Atomics, name, function (ta, index, value) {
      var i = atomicCheck(ta, index, false);
      var old = ta[i];
      if (fn) ta[i] = fn(old, value);
      return name === "store" ? ta[i] : old;
    });
  }
  atomicOp("load", null);
  atomicOp("store", function (o, v) { return v; });
  atomicOp("add", function (o, v) { return o + v; });
  atomicOp("sub", function (o, v) { return o - v; });
  atomicOp("and", function (o, v) { return o & v; });
  atomicOp("or", function (o, v) { return o | v; });
  atomicOp("xor", function (o, v) { return o ^ v; });
  atomicOp("exchange", function (o, v) { return v; });
  defMethod(Atomics, "compareExchange",
    function (ta, index, expected, replacement) {
      var i = atomicCheck(ta, index, false);
      var old = ta[i];
      // Typed-array store normalises expected for compare.
      var probe = new ta.constructor(1);
      probe[0] = expected;
      if (old === probe[0]) ta[i] = replacement;
      return old;
    });
  defMethod(Atomics, "isLockFree", function (size) {
    return [1, 2, 4, 8].indexOf(Number(size)) >= 0;
  });
  defMethod(Atomics, "notify", function (ta, index) {
    atomicCheck(ta, index, true);
    return 0;
  });
  function atomicWait(ta, index, value, timeout) {
    var i = atomicCheck(ta, index, true);
    var probe = new ta.constructor(1);
    probe[0] = value;
    if (ta[i] !== probe[0]) return "not-equal";
    var t = timeout === undefined ? Infinity : Number(timeout);
    if (!(t > 0)) return "timed-out";
    // No other realm can notify us (single-realm SAB), so a
    // finite wait can only time out; spin briefly for short
    // timeouts, refuse to block the realm indefinitely.
    if (t === Infinity)
      throw new TypeError(
        "Atomics.wait would block: no shared realm can notify");
    var end = Date.now() + Math.min(t, 1000);
    while (Date.now() < end) { /* bounded spin */ }
    return "timed-out";
  }
  defMethod(Atomics, "wait", atomicWait);
  defMethod(Atomics, "waitAsync",
    function (ta, index, value, timeout) {
      var i = atomicCheck(ta, index, true);
      var probe = new ta.constructor(1);
      probe[0] = value;
      if (ta[i] !== probe[0])
        return { async: false, value: "not-equal" };
      var t = timeout === undefined ? Infinity : Number(timeout);
      if (!(t > 0))
        return { async: false, value: "timed-out" };
      return {
        async: true,
        value: new Promise(function (resolve) {
          setTimeout(function () { resolve("timed-out"); },
            Math.min(t, 2147483647));
        })
      };
    });
  defMethod(Atomics, "pause", function () { return undefined; });
  try {
    Object.defineProperty(Atomics, Symbol.toStringTag, {
      value: "Atomics", writable: false, configurable: true,
      enumerable: false
    });
  } catch (e) {}
  defGlobal("Atomics", Atomics, false);

  // __TOK_INTL_SECTION__

  // __TOK_NODE_COMPAT_SECTION__

  // WebIDL prototype members are enumerable (unlike ES
  // builtins). defMethod/defGetter default non-enumerable, so
  // flip the web interface prototypes here, once every member
  // is defined. constructor/Symbol.toStringTag stay hidden;
  // a few Node members are non-enumerable by design.
  var NON_ENUM_WEB = {
    AbortSignal: ["reason", "throwIfAborted"],
    PerformanceMark: ["toJSON"],
    PerformanceMeasure: ["toJSON"],
    Performance: ["eventLoopUtilization", "nodeTiming",
      "markResourceTiming", "timerify"],
    BroadcastChannel: ["ref", "unref"]
  };
  [DOMException, Event, CustomEvent, MessageEvent, ErrorEvent,
   PromiseRejectionEvent, CloseEvent, EventTarget,
   AbortController, AbortSignal, Headers, Request, Response,
   Blob, File, FormData, URL, URLSearchParams, URLPattern,
   TextEncoder, TextDecoder, TextEncoderStream, TextDecoderStream,
   Crypto, SubtleCrypto, CryptoKey,
   Performance, PerformanceEntry, PerformanceMark,
   PerformanceMeasure, PerformanceObserver, PerformanceEntryList,
   PerformanceObserverEntryList, PerformanceResourceTiming,
   Navigator, LockManager, Scheduler,
   MessageChannel, MessagePort, BroadcastChannel,
   ReadableStream, ReadableStreamDefaultReader,
   ReadableStreamDefaultController, ReadableByteStreamController,
   ReadableStreamBYOBReader, ReadableStreamBYOBRequest,
   WritableStream, WritableStreamDefaultWriter,
   WritableStreamDefaultController, TransformStream,
   TransformStreamDefaultController, CountQueuingStrategy,
   ByteLengthQueuingStrategy, CompressionStream,
   DecompressionStream]
    .concat(typeof WebSocket === "function" ? [WebSocket] : [])
    .forEach(function (ctor) {
    var proto = ctor.prototype;
    var skip = NON_ENUM_WEB[ctor.name] || [];
    Object.getOwnPropertyNames(proto).forEach(function (k) {
      if (k === "constructor" || skip.indexOf(k) >= 0) return;
      var d = Object.getOwnPropertyDescriptor(proto, k);
      if (!d || d.enumerable || !d.configurable) return;
      d.enumerable = true;
      try { Object.defineProperty(proto, k, d); } catch (e) {}
    });
  });

  // ---- install globals ----
  defGlobal("console", consoleObj, false);
  defGlobal("setTimeout", setTimeoutFn, true);
  defGlobal("setInterval", setIntervalFn, true);
  defGlobal("clearTimeout",
    function clearTimeout(id) { clearTimer(id); }, true);
  defGlobal("clearInterval",
    function clearInterval(id) { clearTimer(id); }, true);
  defGlobal("atob", atobFn, true);
  defGlobal("btoa", btoaFn, true);
  defGlobal("structuredClone", structuredCloneFn, true);
  defGlobal("reportError", reportErrorFn, true);
  defGlobal("fetch", fetchFn, true);
  defGlobal("crypto", cryptoObj, true);
  defGlobal("performance", performanceObj, true);
  defGlobal("navigator", navigatorObj, true);
  defGlobal("scheduler", schedulerObj, true);
  defGlobal("crossOriginIsolated", false, true);
  defGlobal("isSecureContext", true, true);

  [DOMException, Event, CustomEvent, MessageEvent, ErrorEvent,
   PromiseRejectionEvent, CloseEvent, EventTarget,
   AbortController, AbortSignal, Headers, Request, Response,
   Blob, File, FormData, URL, URLSearchParams, URLPattern,
   TextEncoder, TextDecoder, TextEncoderStream, TextDecoderStream,
   ArrayBuffer, DataView, Crypto, SubtleCrypto, CryptoKey,
   Performance, PerformanceEntry, PerformanceMark, PerformanceMeasure,
   PerformanceObserver, PerformanceEntryList,
   PerformanceObserverEntryList, PerformanceResourceTiming,
   Navigator,
   MessageChannel, MessagePort, BroadcastChannel,
   ReadableStream, ReadableStreamDefaultReader,
   ReadableStreamDefaultController, ReadableByteStreamController,
   ReadableStreamBYOBReader, ReadableStreamBYOBRequest,
   WritableStream, WritableStreamDefaultWriter,
   WritableStreamDefaultController, TransformStream,
   TransformStreamDefaultController, CountQueuingStrategy,
   ByteLengthQueuingStrategy, CompressionStream, DecompressionStream]
    .forEach(function (ctor) { defGlobal(ctor.name, ctor, false); });
  Object.keys(typedArrayCtors).forEach(function (name) {
    defGlobal(name, typedArrayCtors[name], false);
  });

  // Host entry points, captured by handle in cli.tok / called
  // by the engine's rejection tracker. Locked
  // (non-writable, non-configurable, non-enumerable): user
  // code can neither overwrite nor delete them.
  Object.defineProperty(globalThis, "__tokLoopStep", {
    value: loopStep, writable: false, configurable: false,
    enumerable: false
  });
  Object.defineProperty(globalThis, "__tokFireUnhandledRejection", {
    value: fireUnhandledRejection, writable: false,
    configurable: false, enumerable: false
  });
  Object.defineProperty(globalThis, "__tokFireRejectionHandled", {
    value: fireRejectionHandled, writable: false,
    configurable: false, enumerable: false
  });
})();
