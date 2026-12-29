// tok-js Node compat layer (RT4, 2026-12-18) -- CLI ONLY.
//
// This file is not standalone: scripts/gen_runtime_prelude.py
// splices it into runtime/prelude.js at the
// __TOK_NODE_COMPAT_SECTION__ marker, inside the prelude
// closure, so it shares the host bridge (ops 9000..9099 in
// jit_shim.c), timers, typed arrays, UTF-8 codec and inspect
// with the WinterTC layer. Pluto's prelude never includes it:
// page realms gain no process/Buffer/require/fs globals.
//
// Security: the CLI is a local runtime. process/fs/require/
// network here are host powers by design; there is no sandbox
// claim (same stance as RT1 fetch). Unsupported Node surface
// (child_process, net/http servers, worker_threads, ...) is
// present as honest stubs throwing ERR_NOT_IMPLEMENTED, never
// silent no-ops. Async fs is callback-queued but the IO itself
// is synchronous on the main thread (no threadpool); that and
// other partials are listed in docs/RUNTIME-COMPAT.md RT4.

  // ---- host helpers ----
  function nodeHostJson(op, a, b, c) {
    var json = host(op, a || 0, b || "", c || "", true);
    if (json === null || json === undefined) return { error: 5 }; // EIO
    try { return JSON.parse(json); }
    catch (e) { return { error: 5 }; }
  }
  function b64OfString(str) { return bytesToB64(utf8Encode(String(str))); }
  function stringOfB64(b64) {
    return utf8Decode(b64ToBytes(b64 || ""), false, false, true).text;
  }
  function b64OfBytes(bytes) { return bytesToB64(bytes); }
  var ERRNO_NAMES = {
    1: "EPERM", 2: "ENOENT", 3: "ESRCH", 4: "EINTR", 5: "EIO",
    6: "ENXIO", 9: "EBADF", 11: "EAGAIN", 12: "ENOMEM",
    13: "EACCES", 14: "EFAULT", 16: "EBUSY", 17: "EEXIST",
    18: "EXDEV", 19: "ENODEV", 20: "ENOTDIR", 21: "EISDIR",
    22: "EINVAL", 24: "EMFILE", 26: "ETXTBSY", 27: "EFBIG",
    28: "ENOSPC", 29: "ESPIPE", 30: "EROFS", 31: "EMLINK",
    32: "EPIPE", 36: "ENAMETOOLONG", 39: "ENOTEMPTY",
    40: "ELOOP", 61: "ENODATA", 95: "ENOTSUP", 110: "ETIMEDOUT",
    111: "ECONNREFUSED"
  };
  var ERRNO_MESSAGES_NODE = {
    1: "operation not permitted", 2: "no such file or directory",
    3: "no such process", 4: "interrupted system call",
    5: "input/output error", 6: "no such device or address",
    9: "bad file descriptor", 11: "resource temporarily unavailable",
    12: "cannot allocate memory", 13: "permission denied",
    14: "bad address", 16: "device or resource busy",
    17: "file already exists", 18: "cross-device link not permitted",
    19: "no such device", 20: "not a directory",
    21: "illegal operation on a directory", 22: "invalid argument",
    24: "too many open files", 26: "text file busy",
    27: "file too large", 28: "no space left on device",
    29: "illegal seek", 30: "read-only file system",
    32: "broken pipe", 36: "file name too long",
    39: "directory not empty", 40: "too many levels of symbolic links",
    61: "no data available", 95: "operation not supported",
    110: "connection timed out", 111: "connection refused"
  };
  function nodeError(errno, syscall, path, dest) {
    var code = ERRNO_NAMES[errno] || ("ERRNO" + errno);
    var msg = code + ": " +
      (ERRNO_MESSAGES_NODE[errno] || "unknown error") +
      (syscall ? ", " + syscall : "");
    if (path !== undefined && path !== null) msg += " '" + path + "'";
    if (dest !== undefined && dest !== null) msg += " -> '" + dest + "'";
    var err = new Error(msg);
    err.code = code;
    err.errno = -errno;
    err.syscall = syscall;
    if (path !== undefined && path !== null) err.path = String(path);
    if (dest !== undefined && dest !== null) err.dest = String(dest);
    return err;
  }
  function throwIfError(result, syscall, path, dest) {
    if (result && result.error) throw nodeError(result.error, syscall, path, dest);
    return result;
  }
  function notImplemented(what) {
    var err = new Error(what + " is not implemented in tok-js (RT4 stub)");
    err.code = "ERR_NOT_IMPLEMENTED";
    return err;
  }
  function invalidArgType(name, expected, value) {
    var err = new TypeError("The \"" + name + "\" argument must be of type " +
      expected + ". Received " + nodeReceived(value));
    err.code = "ERR_INVALID_ARG_TYPE";
    return err;
  }
  function instanceArgType(name, instance, value) {
    var err = new TypeError("The \"" + name +
      "\" argument must be an instance of " + instance +
      ". Received " + nodeReceived(value));
    err.code = "ERR_INVALID_ARG_TYPE";
    return err;
  }
  function invalidArgValue(name, value, reason) {
    var err = new TypeError("The argument '" + name + "' " +
      (reason || "is invalid") + ". Received " + inspect(value, 1));
    err.code = "ERR_INVALID_ARG_VALUE";
    return err;
  }
  // Process/os snapshot from the host (argv, env, cwd, cpus...).
  // Indirect eval only: a direct eval in this closure would
  // capture every prelude binding (engine cap 256) and CJS
  // wrappers must run in global scope anyway.
  var indirectEval = (0, eval);
  var nodeInfo = nodeHostJson(9010, 0, "", "");
  if (nodeInfo.error) nodeInfo = {};
  function infoString(b64) { return b64 ? stringOfB64(b64) : ""; }

  // ---- events / EventEmitter ----
  function EventEmitter() {
    this._events = Object.create(null);
    this._eventsCount = 0;
    this._maxListeners = undefined;
  }
  var eventEmitterProto = {};
  iface("EventEmitter", EventEmitter, eventEmitterProto);
  EventEmitter.defaultMaxListeners = 10;
  var defaultMaxListenersValue = 10;
  function eeEvents(self) {
    if (!self._events) {
      self._events = Object.create(null);
      self._eventsCount = 0;
    }
    return self._events;
  }
  function eeAdd(self, type, listener, prepend, once) {
    if (typeof listener !== "function")
      throw invalidArgType("listener", "function", listener);
    var events = eeEvents(self);
    var wrapped = listener;
    if (once) {
      wrapped = function () {
        self.removeListener(type, wrapped);
        return listener.apply(this, arguments);
      };
      wrapped.listener = listener;
    }
    if (events.newListener && type !== "newListener")
      self.emit("newListener", type, wrapped.listener || wrapped);
    var list = events[type];
    if (!list) {
      events[type] = [wrapped];
      self._eventsCount++;
    } else if (prepend) list.unshift(wrapped);
    else list.push(wrapped);
    var max = self._maxListeners !== undefined
      ? self._maxListeners : defaultMaxListenersValue;
    if (max > 0 && events[type].length > max && !events[type]._warned) {
      events[type]._warned = true;
      if (typeof processObj !== "undefined" && processObj.emitWarning)
        processObj.emitWarning(
          "Possible EventEmitter memory leak detected. " +
          events[type].length + " " + String(type) +
          " listeners added. Use emitter.setMaxListeners() to increase limit",
          "MaxListenersExceededWarning");
    }
    return self;
  }
  defMethod(eventEmitterProto, "on", function (type, listener) {
    return eeAdd(this, type, listener, false, false);
  });
  defMethod(eventEmitterProto, "addListener", function (type, listener) {
    return eeAdd(this, type, listener, false, false);
  });
  defMethod(eventEmitterProto, "once", function (type, listener) {
    return eeAdd(this, type, listener, false, true);
  });
  defMethod(eventEmitterProto, "prependListener", function (type, listener) {
    return eeAdd(this, type, listener, true, false);
  });
  defMethod(eventEmitterProto, "prependOnceListener", function (type, listener) {
    return eeAdd(this, type, listener, true, true);
  });
  defMethod(eventEmitterProto, "off", function (type, listener) {
    return this.removeListener(type, listener);
  });
  defMethod(eventEmitterProto, "removeListener", function (type, listener) {
    if (typeof listener !== "function")
      throw invalidArgType("listener", "function", listener);
    var events = eeEvents(this);
    var list = events[type];
    if (!list) return this;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i] === listener || list[i].listener === listener) {
        list.splice(i, 1);
        break;
      }
    }
    if (!list.length) {
      delete events[type];
      this._eventsCount--;
    }
    if (events.removeListener && type !== "removeListener")
      this.emit("removeListener", type, listener);
    return this;
  });
  defMethod(eventEmitterProto, "removeAllListeners", function (type) {
    var events = eeEvents(this);
    if (type === undefined) {
      this._events = Object.create(null);
      this._eventsCount = 0;
    } else if (events[type]) {
      delete events[type];
      this._eventsCount--;
    }
    return this;
  });
  defMethod(eventEmitterProto, "emit", function (type) {
    var events = eeEvents(this);
    var list = events[type];
    var args = [].slice.call(arguments, 1);
    if (type === "error" && events[Symbol.for("events.errorMonitor")]) {
      var monitors = events[Symbol.for("events.errorMonitor")].slice();
      for (var mi = 0; mi < monitors.length; mi++)
        monitors[mi].apply(this, args);
    }
    if (!list || !list.length) {
      if (type === "error") {
        var err = args[0];
        if (err instanceof Error) throw err;
        var wrapped = new Error("Unhandled error. (" +
          inspect(err, 1) + ")");
        wrapped.code = "ERR_UNHANDLED_ERROR";
        wrapped.context = err;
        throw wrapped;
      }
      return false;
    }
    var copy = list.slice();
    for (var i = 0; i < copy.length; i++) {
      var result = copy[i].apply(this, args);
      if (result && typeof result.then === "function" &&
          (this.captureRejections || captureRejectionsValue)) {
        var self = this;
        result.then(undefined, function (err) {
          var handler = self[Symbol.for("nodejs.rejection")];
          if (typeof handler === "function")
            handler.apply(self, [err, type].concat(args));
          else self.emit("error", err);
        });
      }
    }
    return true;
  });
  defMethod(eventEmitterProto, "listeners", function (type) {
    var list = eeEvents(this)[type] || [];
    return list.map(function (fn) { return fn.listener || fn; });
  });
  defMethod(eventEmitterProto, "rawListeners", function (type) {
    return (eeEvents(this)[type] || []).slice();
  });
  defMethod(eventEmitterProto, "listenerCount", function (type) {
    var list = eeEvents(this)[type];
    return list ? list.length : 0;
  });
  defMethod(eventEmitterProto, "eventNames", function () {
    var events = eeEvents(this);
    return Object.keys(events).concat(
      Object.getOwnPropertySymbols(events).filter(function (sym) {
        return events[sym] && events[sym].length;
      }));
  });
  defMethod(eventEmitterProto, "setMaxListeners", function (n) {
    if (typeof n !== "number" || n < 0 || Number.isNaN(n))
      throw invalidArgValue("setMaxListeners", n, "must be a non-negative number");
    this._maxListeners = n;
    return this;
  });
  defMethod(eventEmitterProto, "getMaxListeners", function () {
    return this._maxListeners !== undefined
      ? this._maxListeners : defaultMaxListenersValue;
  });
  EventEmitter.listenerCount = function (emitter, type) {
    return emitter.listenerCount(type);
  };
  function eeOncePromise(emitter, name, options) {
    return new Promise(function (resolve, reject) {
      function onEvent() {
        cleanup();
        resolve([].slice.call(arguments));
      }
      function onError(err) {
        cleanup();
        reject(err);
      }
      function cleanup() {
        emitter.removeListener(name, onEvent);
        if (name !== "error") emitter.removeListener("error", onError);
      }
      emitter.once(name, onEvent);
      if (name !== "error") emitter.once("error", onError);
      if (options && options.signal) {
        if (options.signal.aborted) {
          cleanup();
          reject(options.signal.reason);
        } else {
          options.signal.addEventListener("abort", function () {
            cleanup();
            reject(options.signal.reason);
          }, { once: true });
        }
      }
    });
  }
  EventEmitter.once = eeOncePromise;
  var captureRejectionsValue = false;

  // ---- Buffer ----
  // Buffer instances are Uint8Array views (prelude proxy) with
  // Buffer.prototype spliced in: instanceof Uint8Array and
  // Buffer both hold, index access and .buffer/.byteOffset are
  // the typed-array ones, slice/subarray share memory like Node.
  var nodeBufferBrand = new WeakMap();
  function Buffer(arg, encodingOrOffset, length) {
    // Deprecated constructor shape: Buffer(size|string|array).
    if (typeof arg === "number") return Buffer.alloc(arg);
    return Buffer.from(arg, encodingOrOffset, length);
  }
  var bufferProto = Object.create(Uint8ArrayCtor.prototype);
  iface("Buffer", Buffer, bufferProto);
  Object.setPrototypeOf(Buffer, Uint8ArrayCtor);
  Buffer.poolSize = 65536;
  function makeBuffer(bytes) {
    var buf = new Uint8ArrayCtor(bytes);
    Object.setPrototypeOf(buf, bufferProto);
    nodeBufferBrand.set(buf, true);
    return buf;
  }
  function makeBufferView(arrayBuffer, byteOffset, length) {
    var buf = new Uint8ArrayCtor(arrayBuffer, byteOffset, length);
    Object.setPrototypeOf(buf, bufferProto);
    nodeBufferBrand.set(buf, true);
    return buf;
  }
  function bufferBytes(buf) { return toBytes(buf, "Buffer"); }
  var BUFFER_ENCODINGS = {
    utf8: "utf8", "utf-8": "utf8", utf16le: "utf16le",
    "utf-16le": "utf16le", ucs2: "utf16le", "ucs-2": "utf16le",
    latin1: "latin1", binary: "latin1", ascii: "ascii",
    base64: "base64", base64url: "base64url", hex: "hex"
  };
  function normalizeEncoding(enc, fallback) {
    if (enc === undefined || enc === null) return fallback || "utf8";
    var norm = BUFFER_ENCODINGS[String(enc).toLowerCase()];
    if (!norm) {
      var err = new TypeError("Unknown encoding: " + enc);
      err.code = "ERR_UNKNOWN_ENCODING";
      throw err;
    }
    return norm;
  }
  function stringToBytes(str, enc) {
    str = String(str);
    if (enc === "utf8") return utf8Encode(str);
    if (enc === "utf16le") {
      var out = [];
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        out.push(c & 255, (c >> 8) & 255);
      }
      return out;
    }
    if (enc === "latin1" || enc === "ascii") {
      var bytes = [];
      for (var j = 0; j < str.length; j++)
        bytes.push(str.charCodeAt(j) & 255);
      return bytes;
    }
    if (enc === "hex") {
      var hex = [];
      var clean = str.replace(/[^0-9a-fA-F]/g, "");
      for (var k = 0; k + 1 < clean.length; k += 2)
        hex.push(parseInt(clean.slice(k, k + 2), 16));
      return hex;
    }
    // base64 / base64url: Node is lenient about junk/padding.
    var b64 = str.replace(/-/g, "+").replace(/_/g, "/")
      .replace(/[^A-Za-z0-9+/=]/g, "");
    return b64ToBytes(b64);
  }
  function bytesToString(bytes, enc) {
    if (enc === "utf8") return utf8Decode(bytes, false, false, true).text;
    if (enc === "utf16le") {
      var parts = [];
      var units = [];
      for (var i = 0; i + 1 < bytes.length; i += 2) {
        units.push(bytes[i] | (bytes[i + 1] << 8));
        if (units.length >= 8192) {
          parts.push(String.fromCharCode.apply(null, units));
          units = [];
        }
      }
      parts.push(String.fromCharCode.apply(null, units));
      return parts.join("");
    }
    if (enc === "latin1" || enc === "ascii") {
      var lparts = [];
      var lunits = [];
      for (var j = 0; j < bytes.length; j++) {
        var b = bytes[j];
        lunits.push(enc === "ascii" ? b & 127 : b);
        if (lunits.length >= 8192) {
          lparts.push(String.fromCharCode.apply(null, lunits));
          lunits = [];
        }
      }
      lparts.push(String.fromCharCode.apply(null, lunits));
      return lparts.join("");
    }
    if (enc === "hex") {
      return bytes.map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    }
    var b64 = bytesToB64(bytes);
    if (enc === "base64url")
      b64 = b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return b64;
  }
  Buffer.isBuffer = function (obj) {
    return !!(obj && typeof obj === "object" && nodeBufferBrand.has(obj));
  };
  Buffer.isEncoding = function (enc) {
    return typeof enc === "string" &&
      !!BUFFER_ENCODINGS[enc.toLowerCase()];
  };
  Buffer.from = function (value, encodingOrOffset, length) {
    if (typeof value === "string")
      return makeBuffer(stringToBytes(value,
        normalizeEncoding(encodingOrOffset)));
    if (isArrayBuffer(value)) {
      var off = encodingOrOffset === undefined
        ? 0 : toIntegerOrInfinity(encodingOrOffset);
      return makeBufferView(value, off, length);
    }
    if (isTypedArray(value) || dataViewBrand.has(value))
      return makeBuffer(toBytes(value, "Buffer.from"));
    if (Array.isArray(value) ||
        (value !== null && typeof value === "object" &&
         typeof value.length === "number")) {
      var bytes = [];
      for (var i = 0; i < value.length; i++)
        bytes.push(Number(value[i]) & 255);
      return makeBuffer(bytes);
    }
    if (value !== null && typeof value === "object" &&
        value.type === "Buffer" && Array.isArray(value.data))
      return makeBuffer(value.data.map(function (b) { return b & 255; }));
    if (value !== null && typeof value === "object" &&
        typeof value[Symbol.iterator] === "function")
      return makeBuffer(Array.from(value).map(function (b) {
        return Number(b) & 255;
      }));
    var fromErr = new TypeError(
      "The first argument must be of type string or an " +
      "instance of Buffer, ArrayBuffer, or Array or an " +
      "Array-like Object. Received " + nodeReceived(value));
    fromErr.code = "ERR_INVALID_ARG_TYPE";
    throw fromErr;
  };
  function allocBuffer(size, fill, encoding) {
    if (typeof size !== "number")
      throw invalidArgType("size", "number", size);
    size = toIntegerOrInfinity(size);
    if (size < 0 || size > 2147483647) {
      var err = new RangeError("The value of \"size\" is out of range. " +
        "It must be >= 0 && <= 9007199254740991. Received " + size);
      err.code = "ERR_OUT_OF_RANGE";
      throw err;
    }
    var buf = makeBuffer(new Array(size).fill(0));
    if (fill !== undefined && fill !== 0) buf.fill(fill, encoding);
    return buf;
  }
  Buffer.alloc = function (size, fill, encoding) {
    return allocBuffer(size, fill, encoding);
  };
  // No uninitialised memory to leak in this engine: unsafe is
  // zero-filled too (documented; contents are not Node's junk).
  Buffer.allocUnsafe = function (size) { return allocBuffer(size); };
  Buffer.allocUnsafeSlow = function (size) { return allocBuffer(size); };
  Buffer.concat = function (list, totalLength) {
    if (!Array.isArray(list))
      throw instanceArgType("list", "Array", list);
    if (totalLength !== undefined &&
        typeof totalLength !== "number")
      throw invalidArgType("length", "number", totalLength);
    var parts = list.map(function (item, index) {
      if (!Buffer.isBuffer(item) &&
          !(isTypedArray(item) &&
            item[Symbol.toStringTag] === "Uint8Array"))
        throw instanceArgType("list[" + index + "]",
                              "Buffer or Uint8Array", item);
      return bufferBytes(item);
    });
    var total = totalLength === undefined
      ? parts.reduce(function (n, p) { return n + p.length; }, 0)
      : toIntegerOrInfinity(totalLength);
    var out = new Array(Math.max(total, 0)).fill(0);
    var pos = 0;
    for (var i = 0; i < parts.length && pos < total; i++) {
      var part = parts[i];
      var n = Math.min(part.length, total - pos);
      for (var j = 0; j < n; j++) out[pos + j] = part[j];
      pos += n;
    }
    return makeBuffer(out);
  };
  Buffer.byteLength = function (string, encoding) {
    if (isTypedArray(string) || isArrayBuffer(string) ||
        dataViewBrand.has(string))
      return toBytes(string, "Buffer.byteLength").length;
    var enc = "utf8";
    if (encoding !== undefined && encoding !== null)
      enc = BUFFER_ENCODINGS[String(encoding).toLowerCase()] ||
        "utf8";
    return stringToBytes(String(string), enc).length;
  };
  function checkBufferArg(name, value) {
    if (!Buffer.isBuffer(value) &&
        !(isTypedArray(value) &&
          value[Symbol.toStringTag] === "Uint8Array"))
      throw instanceArgType(name, "Buffer or Uint8Array", value);
  }
  Buffer.compare = function (a, b) {
    checkBufferArg("buf1", a);
    checkBufferArg("buf2", b);
    var ba = bufferBytes(a), bb = bufferBytes(b);
    var n = Math.min(ba.length, bb.length);
    for (var i = 0; i < n; i++)
      if (ba[i] !== bb[i]) return ba[i] < bb[i] ? -1 : 1;
    return ba.length === bb.length ? 0 : (ba.length < bb.length ? -1 : 1);
  };
  function bufferRange(self, start, end) {
    var len = self.length;
    var from = start === undefined ? 0
      : clampIndex(toIntegerOrInfinity(start), len);
    var to = end === undefined ? len
      : clampIndex(toIntegerOrInfinity(end), len);
    if (to < from) to = from;
    return [from, to];
  }
  defMethod(bufferProto, "toString", function (encoding, start, end) {
    if (!Buffer.isBuffer(this))
      throw new TypeError("Buffer.prototype.toString: illegal invocation");
    var range = bufferRange(this, start, end);
    return bytesToString(
      bufferBytes(this).slice(range[0], range[1]),
      normalizeEncoding(encoding));
  });
  defMethod(bufferProto, "write", function (string, offset, length, encoding) {
    if (typeof offset === "string") { encoding = offset; offset = 0; }
    if (typeof length === "string") { encoding = length; length = undefined; }
    offset = offset === undefined ? 0 : toIntegerOrInfinity(offset);
    var bytes = stringToBytes(String(string), normalizeEncoding(encoding));
    var max = length === undefined ? bytes.length
      : Math.min(bytes.length, toIntegerOrInfinity(length));
    var written = 0;
    while (written < max && offset + written < this.length &&
           offset + written >= 0) {
      this[offset + written] = bytes[written];
      written++;
    }
    return written;
  });
  defMethod(bufferProto, "fill", function (value, offset, end, encoding) {
    if (typeof offset === "string") { encoding = offset; offset = 0; }
    if (typeof end === "string") { encoding = end; end = undefined; }
    var range = bufferRange(this, offset, end);
    var pattern;
    if (typeof value === "number") pattern = [value & 255];
    else if (typeof value === "string")
      pattern = stringToBytes(value, normalizeEncoding(encoding));
    else if (isTypedArray(value)) pattern = bufferBytes(value);
    else pattern = [0];
    if (!pattern.length) pattern = [0];
    for (var i = range[0]; i < range[1]; i++)
      this[i] = pattern[(i - range[0]) % pattern.length];
    return this;
  });
  defMethod(bufferProto, "copy", function (target, targetStart, sourceStart, sourceEnd) {
    var range = bufferRange(this, sourceStart, sourceEnd);
    var tStart = targetStart === undefined
      ? 0 : clampIndex(toIntegerOrInfinity(targetStart), target.length);
    var n = Math.min(range[1] - range[0], target.length - tStart);
    var snapshot = bufferBytes(this).slice(range[0], range[0] + n);
    for (var i = 0; i < n; i++) target[tStart + i] = snapshot[i];
    return n;
  });
  function bufferSubarray(self, start, end) {
    var range = bufferRange(self, start, end);
    var internal = viewBrand.get(self);
    return makeBufferView(internal.buffer,
      internal.byteOffset + range[0], range[1] - range[0]);
  }
  defMethod(bufferProto, "subarray", function (start, end) {
    return bufferSubarray(this, start, end);
  });
  // Node Buffer#slice shares memory (unlike Uint8Array#slice).
  defMethod(bufferProto, "slice", function (start, end) {
    return bufferSubarray(this, start, end);
  });
  defMethod(bufferProto, "equals", function (other) {
    return Buffer.compare(this, other) === 0;
  });
  defMethod(bufferProto, "compare", function (other, targetStart, targetEnd, sourceStart, sourceEnd) {
    var a = this.subarray(sourceStart, sourceEnd);
    var b = other.subarray ? other.subarray(targetStart, targetEnd) : other;
    return Buffer.compare(a, b);
  });
  function bufferSearch(self, value, byteOffset, encoding, last) {
    var bytes = bufferBytes(self);
    var needle;
    if (typeof value === "number") needle = [value & 255];
    else if (typeof value === "string") {
      if (typeof byteOffset === "string") {
        encoding = byteOffset; byteOffset = 0;
      }
      needle = stringToBytes(value, normalizeEncoding(encoding));
    } else if (isTypedArray(value)) needle = bufferBytes(value);
    else {
      var searchErr = new TypeError(
        "The \"value\" argument must be one of type number " +
        "or string or an instance of Buffer or Uint8Array. " +
        "Received " + nodeReceived(value));
      searchErr.code = "ERR_INVALID_ARG_TYPE";
      throw searchErr;
    }
    var from = byteOffset === undefined ? 0 : toIntegerOrInfinity(byteOffset);
    if (!needle.length) return last ? bytes.length : Math.min(Math.max(from, 0), bytes.length);
    if (last) {
      var startAt = byteOffset === undefined ? bytes.length - needle.length
        : Math.min(from < 0 ? bytes.length + from : from,
                   bytes.length - needle.length);
      for (var i = startAt; i >= 0; i--) {
        var okL = true;
        for (var j = 0; j < needle.length; j++)
          if (bytes[i + j] !== needle[j]) { okL = false; break; }
        if (okL) return i;
      }
      return -1;
    }
    if (from < 0) from = Math.max(bytes.length + from, 0);
    for (var k = from; k + needle.length <= bytes.length; k++) {
      var ok = true;
      for (var m = 0; m < needle.length; m++)
        if (bytes[k + m] !== needle[m]) { ok = false; break; }
      if (ok) return k;
    }
    return -1;
  }
  defMethod(bufferProto, "indexOf", function (value, byteOffset, encoding) {
    return bufferSearch(this, value, byteOffset, encoding, false);
  });
  defMethod(bufferProto, "lastIndexOf", function (value, byteOffset, encoding) {
    return bufferSearch(this, value, byteOffset, encoding, true);
  });
  defMethod(bufferProto, "includes", function (value, byteOffset, encoding) {
    return bufferSearch(this, value, byteOffset, encoding, false) !== -1;
  });
  defMethod(bufferProto, "toJSON", function () {
    return { type: "Buffer", data: bufferBytes(this) };
  });
  defMethod(bufferProto, "swap16", function () {
    if (this.length % 2) {
      var swapErr = new RangeError(
        "Buffer size must be a multiple of 16-bits");
      swapErr.code = "ERR_INVALID_BUFFER_SIZE";
      throw swapErr;
    }
    for (var i = 0; i < this.length; i += 2) {
      var t = this[i]; this[i] = this[i + 1]; this[i + 1] = t;
    }
    return this;
  });
  defMethod(bufferProto, "swap32", function () {
    if (this.length % 4) {
      var swapErr = new RangeError(
        "Buffer size must be a multiple of 32-bits");
      swapErr.code = "ERR_INVALID_BUFFER_SIZE";
      throw swapErr;
    }
    for (var i = 0; i < this.length; i += 4) {
      var a = this[i], b = this[i + 1];
      this[i] = this[i + 3]; this[i + 1] = this[i + 2];
      this[i + 2] = b; this[i + 3] = a;
    }
    return this;
  });
  defMethod(bufferProto, "swap64", function () {
    if (this.length % 8) {
      var swapErr = new RangeError(
        "Buffer size must be a multiple of 64-bits");
      swapErr.code = "ERR_INVALID_BUFFER_SIZE";
      throw swapErr;
    }
    for (var i = 0; i < this.length; i += 8)
      for (var j = 0; j < 4; j++) {
        var t = this[i + j];
        this[i + j] = this[i + 7 - j];
        this[i + 7 - j] = t;
      }
    return this;
  });
  // read/write integer + float family
  function checkOffset(buf, offset, size) {
    offset = offset === undefined ? 0 : toIntegerOrInfinity(offset);
    if (offset < 0 || offset + size > buf.length) {
      var err = new RangeError("The value of \"offset\" is out of range. " +
        "It must be >= 0 and <= " + (buf.length - size) +
        ". Received " + offset);
      err.code = "ERR_OUT_OF_RANGE";
      throw err;
    }
    return offset;
  }
  function checkByteLength(byteLength) {
    if (typeof byteLength !== "number")
      throw invalidArgType("byteLength", "number", byteLength);
    if (byteLength < 1 || byteLength > 6) {
      var err = new RangeError(
        "The value of \"byteLength\" is out of range. It " +
        "must be >= 1 and <= 6. Received " + byteLength);
      err.code = "ERR_OUT_OF_RANGE";
      throw err;
    }
  }
  function readIntBytes(buf, offset, size, littleEndian, signed) {
    var bytes = bufferBytes(buf);
    var value = 0;
    if (littleEndian) {
      for (var i = size - 1; i >= 0; i--)
        value = value * 256 + bytes[offset + i];
    } else {
      for (var j = 0; j < size; j++)
        value = value * 256 + bytes[offset + j];
    }
    if (signed && value >= Math.pow(2, size * 8 - 1))
      value -= Math.pow(2, size * 8);
    return value;
  }
  function writeIntBytes(buf, value, offset, size, littleEndian,
                         signed) {
    if (typeof value !== "number")
      throw invalidArgType("value", "number", value);
    var bits = size * 8;
    var min = signed ? -Math.pow(2, bits - 1) : 0;
    var max = signed ? Math.pow(2, bits - 1) - 1
                     : Math.pow(2, bits) - 1;
    if (value < min || value > max) {
      var rangeErr = new RangeError(
        "The value of \"value\" is out of range. It must be " +
        ">= " + min + " and <= " + max + ". Received " + value);
      rangeErr.code = "ERR_OUT_OF_RANGE";
      throw rangeErr;
    }
    var uv = value < 0 ? value + Math.pow(2, size * 8) : value;
    for (var i = 0; i < size; i++) {
      var byte = Math.floor(uv / Math.pow(256, i)) % 256;
      buf[offset + (littleEndian ? i : size - 1 - i)] = byte;
    }
    return offset + size;
  }
  [[1, "8"], [2, "16"], [4, "32"]].forEach(function (pair) {
    var size = pair[0], bits = pair[1];
    ["LE", "BE"].forEach(function (endian) {
      var le = endian === "LE";
      if (size === 1 && endian === "BE") return; // no UInt8BE in Node
      var suffix = size === 1 ? "" : endian;
      defMethod(bufferProto, "readUInt" + bits + suffix, function (offset) {
        return readIntBytes(this, checkOffset(this, offset, size), size, le, false);
      });
      defMethod(bufferProto, "readInt" + bits + suffix, function (offset) {
        return readIntBytes(this, checkOffset(this, offset, size), size, le, true);
      });
      defMethod(bufferProto, "writeUInt" + bits + suffix, function (value, offset) {
        return writeIntBytes(this, value, checkOffset(this, offset, size), size, le, false);
      });
      defMethod(bufferProto, "writeInt" + bits + suffix, function (value, offset) {
        return writeIntBytes(this, value, checkOffset(this, offset, size), size, le, true);
      });
    });
  });
  ["LE", "BE"].forEach(function (endian) {
    var le = endian === "LE";
    defMethod(bufferProto, "readUInt" + endian, function (offset, byteLength) {
      checkByteLength(byteLength);
      return readIntBytes(this, checkOffset(this, offset, byteLength),
        byteLength, le, false);
    });
    defMethod(bufferProto, "readInt" + endian, function (offset, byteLength) {
      checkByteLength(byteLength);
      return readIntBytes(this, checkOffset(this, offset, byteLength),
        byteLength, le, true);
    });
    defMethod(bufferProto, "writeUInt" + endian, function (value, offset, byteLength) {
      checkByteLength(byteLength);
      return writeIntBytes(this, value,
        checkOffset(this, offset, byteLength), byteLength, le,
        false);
    });
    defMethod(bufferProto, "writeInt" + endian, function (value, offset, byteLength) {
      checkByteLength(byteLength);
      return writeIntBytes(this, value,
        checkOffset(this, offset, byteLength), byteLength, le,
        true);
    });
    defMethod(bufferProto, "readFloat" + endian, function (offset) {
      offset = checkOffset(this, offset, 4);
      return readFloat(bufferBytes(this), offset, 4, le);
    });
    defMethod(bufferProto, "readDouble" + endian, function (offset) {
      offset = checkOffset(this, offset, 8);
      return readFloat(bufferBytes(this), offset, 8, le);
    });
    defMethod(bufferProto, "writeFloat" + endian, function (value, offset) {
      offset = checkOffset(this, offset, 4);
      var bytes = [0, 0, 0, 0];
      writeFloat(bytes, 0, Number(value), 4, le);
      for (var i = 0; i < 4; i++) this[offset + i] = bytes[i];
      return offset + 4;
    });
    defMethod(bufferProto, "writeDouble" + endian, function (value, offset) {
      offset = checkOffset(this, offset, 8);
      var bytes = [0, 0, 0, 0, 0, 0, 0, 0];
      writeFloat(bytes, 0, Number(value), 8, le);
      for (var i = 0; i < 8; i++) this[offset + i] = bytes[i];
      return offset + 8;
    });
    defMethod(bufferProto, "readBigUInt64" + endian, function (offset) {
      offset = checkOffset(this, offset, 8);
      var bytes = bufferBytes(this);
      var v = 0n;
      for (var i = 0; i < 8; i++)
        v = (v << 8n) | BigInt(bytes[offset + (le ? 7 - i : i)]);
      return v;
    });
    defMethod(bufferProto, "readBigInt64" + endian, function (offset) {
      return BigInt.asIntN(64, this["readBigUInt64" + endian](offset));
    });
    defMethod(bufferProto, "writeBigUInt64" + endian, function (value, offset) {
      offset = checkOffset(this, offset, 8);
      var v = BigInt.asUintN(64, BigInt(value));
      for (var i = 0; i < 8; i++) {
        this[offset + (le ? i : 7 - i)] = Number(v & 255n);
        v >>= 8n;
      }
      return offset + 8;
    });
    defMethod(bufferProto, "writeBigInt64" + endian, function (value, offset) {
      return this["writeBigUInt64" + endian](value, offset);
    });
  });
  // Buffer.prototype already set by iface() above
  // util.inspect / console shape: <Buffer 68 65 6c 6c 6f>
  inspectHook = function (v) {
    if (Buffer.isBuffer(v)) {
      var bytes = bufferBytes(v);
      var lim = Math.min(bytes.length, 50);
      var hex = bytes.slice(0, lim).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join(" ");
      if (bytes.length > lim)
        hex += (hex ? " " : "") + "... " + (bytes.length - lim) + " more bytes";
      return "<Buffer" + (hex ? " " + hex : "") + ">";
    }
    // brand check, not instanceof: engine Proxy instanceof
    // matches every constructor (RT1 quirk)
    if (timeoutBrand.has(v)) return "Timeout { _idleTimeout: -1 }";
    return null;
  };
  var bufferModule = {
    Buffer: Buffer,
    kMaxLength: 2147483647,
    kStringMaxLength: 536870888,
    constants: { MAX_LENGTH: 2147483647, MAX_STRING_LENGTH: 536870888 },
    isBuffer: Buffer.isBuffer,
    isEncoding: Buffer.isEncoding,
    byteLength: Buffer.byteLength,
    compare: Buffer.compare,
    concat: Buffer.concat,
    alloc: Buffer.alloc,
    allocUnsafe: Buffer.allocUnsafe,
    allocUnsafeSlow: Buffer.allocUnsafeSlow,
    from: Buffer.from,
    // Node 24 also exports these from node:buffer
    atob: atobFn, btoa: btoaFn,
    Blob: Blob, File: File,
    transcode: function (source, fromEnc, toEnc) {
      checkBufferArg("source", source);
      var text = bytesToString(bufferBytes(source),
                               normalizeEncoding(fromEnc));
      return makeBuffer(stringToBytes(text,
                                      normalizeEncoding(toEnc)));
    },
    resolveObjectURL: function () { throw notImplemented("buffer.resolveObjectURL"); }
  };

  // ---- path (posix + win32 shape) ----
  function makePathModule(isWin) {
    var sep = isWin ? "\\" : "/";
    var delimiter = isWin ? ";" : ":";
    function assertPath(p) {
      if (typeof p !== "string") throw invalidArgType("path", "string", p);
      return p;
    }
    function splitRoot(p) {
      if (isWin) {
        var m = p.match(/^([a-zA-Z]:)?([\\/]+)?/);
        var drive = m[1] || "";
        var rooted = !!m[2];
        return {
          root: drive + (rooted ? "\\" : ""),
          rest: p.slice(m[0].length),
          absolute: rooted
        };
      }
      var abs = p.startsWith("/");
      return { root: abs ? "/" : "", rest: abs ? p.slice(1) : p, absolute: abs };
    }
    function normalize(p) {
      assertPath(p);
      if (p === "") return ".";
      var parts = splitRoot(p);
      var segs = [];
      parts.rest.split(isWin ? /[\\/]+/ : /\/+/).forEach(function (seg) {
        if (seg === "" || seg === ".") return;
        if (seg === "..") {
          if (segs.length && segs[segs.length - 1] !== "..") segs.pop();
          else if (!parts.absolute) segs.push("..");
        } else segs.push(seg);
      });
      var joined = segs.join(sep);
      var trailing = /[\\/]$/.test(p) && joined !== "";
      var out = parts.root + joined;
      if (out === "") return ".";
      if (trailing && !out.endsWith(sep)) out += sep;
      return out;
    }
    function isAbsolute(p) {
      assertPath(p);
      if (isWin) return /^[\\/]/.test(p) || /^[a-zA-Z]:[\\/]/.test(p);
      return p.startsWith("/");
    }
    function join() {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) {
        assertPath(arguments[i]);
        if (arguments[i] !== "") parts.push(arguments[i]);
      }
      if (!parts.length) return ".";
      return normalize(parts.join(sep));
    }
    function resolve() {
      var resolved = "";
      var absolute = false;
      for (var i = arguments.length - 1; i >= 0 && !absolute; i--) {
        var p = assertPath(arguments[i]);
        if (p === "") continue;
        resolved = p + (resolved ? sep + resolved : "");
        absolute = isAbsolute(p);
      }
      if (!absolute) {
        var cwd = isWin ? "C:\\" : processObj.cwd();
        resolved = cwd + (resolved ? sep + resolved : "");
      }
      return normalize(resolved);
    }
    function dirname(p) {
      assertPath(p);
      var norm = p.replace(/[\\/]+$/, "");
      if (norm === "") return isAbsolute(p) ? sep : ".";
      var idx = Math.max(norm.lastIndexOf("/"),
        isWin ? norm.lastIndexOf("\\") : -1);
      if (idx < 0) return ".";
      if (idx === 0) return sep;
      var dir = norm.slice(0, idx).replace(/[\\/]+$/, "");
      if (isWin && /^[a-zA-Z]:$/.test(dir)) return dir + "\\";
      return dir === "" ? sep : dir;
    }
    function basename(p, ext) {
      assertPath(p);
      if (ext !== undefined && typeof ext !== "string")
        throw invalidArgType("ext", "string", ext);
      var norm = p.replace(/[\\/]+$/, "");
      var idx = Math.max(norm.lastIndexOf("/"),
        isWin ? norm.lastIndexOf("\\") : -1);
      var base = idx >= 0 ? norm.slice(idx + 1) : norm;
      if (ext && base.length > ext.length && base.endsWith(ext))
        base = base.slice(0, -ext.length);
      return base;
    }
    function extname(p) {
      assertPath(p);
      var base = basename(p);
      var idx = base.lastIndexOf(".");
      if (idx <= 0) return "";
      return base.slice(idx);
    }
    function parse(p) {
      assertPath(p);
      var root = splitRoot(p).root;
      var dir = dirname(p);
      var base = basename(p);
      var ext = extname(p);
      var name = ext ? base.slice(0, -ext.length) : base;
      if (dir === "." && !p.includes("/") && !(isWin && p.includes("\\")))
        dir = "";
      return { root: root, dir: dir, base: base, ext: ext, name: name };
    }
    function format(obj) {
      if (obj === null || typeof obj !== "object")
        throw invalidArgType("pathObject", "object", obj);
      var dir = obj.dir || obj.root || "";
      var base = obj.base ||
        ((obj.name || "") + (obj.ext || ""));
      if (!dir) return base;
      if (dir === obj.root && dir.endsWith(sep)) return dir + base;
      return dir.replace(/[\\/]+$/, "") + sep + base;
    }
    function relative(from, to) {
      var fromParts = resolve(from).split(sep).filter(Boolean);
      var toParts = resolve(to).split(sep).filter(Boolean);
      var i = 0;
      while (i < fromParts.length && i < toParts.length &&
             fromParts[i] === toParts[i]) i++;
      var out = [];
      for (var j = i; j < fromParts.length; j++) out.push("..");
      for (var k = i; k < toParts.length; k++) out.push(toParts[k]);
      return out.join(sep);
    }
    function toNamespacedPath(p) { return p; }
    function matchesGlob(p, pattern) {
      // Minimal glob: **, *, ? over path segments.
      var re = "^";
      var i = 0;
      while (i < pattern.length) {
        if (pattern.startsWith("**/", i)) { re += "(?:.*/)?"; i += 3; }
        else if (pattern.startsWith("**", i)) { re += ".*"; i += 2; }
        else if (pattern[i] === "*") { re += "[^/]*"; i++; }
        else if (pattern[i] === "?") { re += "[^/]"; i++; }
        else {
          re += pattern[i].replace(/[.+^${}()|[\]\\]/g, "\\$&");
          i++;
        }
      }
      return new RegExp(re + "$").test(p);
    }
    var mod = {
      sep: sep, delimiter: delimiter,
      normalize: normalize, isAbsolute: isAbsolute, join: join,
      resolve: resolve, dirname: dirname, basename: basename,
      extname: extname, parse: parse, format: format,
      relative: relative, toNamespacedPath: toNamespacedPath,
      matchesGlob: matchesGlob
    };
    return mod;
  }
  var pathPosix = makePathModule(false);
  var pathWin32 = makePathModule(true);
  var pathModule = Object.assign({}, pathPosix, {
    posix: pathPosix, win32: pathWin32
  });
  pathPosix.posix = pathPosix;
  pathPosix.win32 = pathWin32;
  pathWin32.posix = pathPosix;
  pathWin32.win32 = pathWin32;

  // ---- stream basics ----
  // Buffered push model: Readable.push() queues chunks, flowing
  // mode (data listener / resume / pipe) drains them as tasks;
  // Writable serialises _write calls; Transform is Duplex with
  // _transform. Backpressure is advisory (write() returns
  // whether the queue is below highWaterMark), matching Node's
  // contract shape without a real poll loop per stream.
  function streamState() {
    return {
      readable: false, writable: false, destroyed: false,
      ended: false, finished: false, flowing: null,
      buffer: [], reading: false, encoding: null,
      writeQueue: [], writing: false, endCalled: false,
      errored: null, closed: false, pipes: [], paused: false
    };
  }
  function chunkToBuffer(chunk, encoding) {
    if (Buffer.isBuffer(chunk)) return chunk;
    if (isTypedArray(chunk)) return Buffer.from(chunk);
    if (typeof chunk === "string")
      return Buffer.from(chunk, encoding || "utf8");
    return chunk;
  }
  function Readable(options) {
    EventEmitter.call(this);
    options = options || {};
    this._stream = streamState();
    this._stream.readable = true;
    this.readable = true;
    this.readableEnded = false;
    this.destroyed = false;
    this.readableHighWaterMark = options.highWaterMark || 16384;
    this.readableObjectMode = !!options.objectMode;
    this._stream.objectMode = !!options.objectMode;
    this.readableLength = 0;
    this.readableFlowing = null;
    if (options.read) this._read = options.read;
    if (options.destroy) this._destroy = options.destroy;
    if (options.encoding) this.setEncoding(options.encoding);
    var self = this;
    this.on("newListener", function (type) {
      if (type === "data" && self._stream.flowing === null)
        queueMicrotask(function () { self.resume(); });
    });
  }
  var nodeReadableProto = Object.create(eventEmitterProto);
  iface("Readable", Readable, nodeReadableProto);
  Object.setPrototypeOf(Readable, EventEmitter);
  function readableEmitChunk(stream, chunk) {
    var st = stream._stream;
    if (st.encoding && Buffer.isBuffer(chunk))
      chunk = chunk.toString(st.encoding);
    stream.emit("data", chunk);
  }
  function readableDrain(stream) {
    var st = stream._stream;
    if (st.destroyed) return;
    while (st.flowing && st.buffer.length) {
      var chunk = st.buffer.shift();
      stream.readableLength = st.buffer.reduce(function (n, c) {
        return n + (c && c.length ? c.length : 0);
      }, 0);
      if (chunk === null) {
        if (!st.ended) {
          st.ended = true;
          stream.readableEnded = true;
          stream.readable = false;
          queueTask(function () {
            stream.emit("end");
            stream.emit("close");
            st.closed = true;
          });
        }
        return;
      }
      readableEmitChunk(stream, chunk);
      if (!st.flowing) return;
    }
    if (st.flowing && !st.ended && !st.reading) {
      st.reading = true;
      try {
        if (stream._read) stream._read(stream.readableHighWaterMark);
      } catch (e) {
        stream.destroy(e);
      }
      st.reading = false;
      if (st.buffer.length) queueTask(function () { readableDrain(stream); });
    }
  }
  defMethod(nodeReadableProto, "push", function (chunk, encoding) {
    var st = this._stream;
    if (st.destroyed || st.ended) return false;
    if (chunk !== null && !st.objectMode)
      chunk = chunkToBuffer(chunk, encoding);
    st.buffer.push(chunk);
    if (chunk && chunk.length) this.readableLength += chunk.length;
    var self = this;
    if (st.flowing) queueTask(function () { readableDrain(self); });
    else this.emit("readable");
    return this.readableLength < this.readableHighWaterMark;
  });
  defMethod(nodeReadableProto, "read", function (size) {
    var st = this._stream;
    if (!st.buffer.length) {
      if (!st.ended && this._read && !st.reading) {
        st.reading = true;
        try { this._read(size || this.readableHighWaterMark); }
        catch (e) { this.destroy(e); }
        st.reading = false;
      }
      if (!st.buffer.length) return null;
    }
    var chunk = st.buffer.shift();
    if (chunk === null) {
      if (!st.ended) {
        st.ended = true;
        this.readableEnded = true;
        this.readable = false;
        var self = this;
        queueTask(function () {
          self.emit("end");
          self.emit("close");
        });
      }
      return null;
    }
    if (size && Buffer.isBuffer(chunk) && chunk.length > size) {
      st.buffer.unshift(chunk.subarray(size));
      chunk = chunk.subarray(0, size);
    }
    if (st.encoding && Buffer.isBuffer(chunk))
      return chunk.toString(st.encoding);
    return chunk;
  });
  defMethod(nodeReadableProto, "setEncoding", function (encoding) {
    this._stream.encoding = normalizeEncoding(encoding);
    return this;
  });
  defMethod(nodeReadableProto, "resume", function () {
    var st = this._stream;
    if (!st.flowing) {
      st.flowing = true;
      st.paused = false;
      this.readableFlowing = true;
      var self = this;
      queueTask(function () { readableDrain(self); });
    }
    return this;
  });
  defMethod(nodeReadableProto, "pause", function () {
    this._stream.flowing = false;
    this._stream.paused = true;
    this.readableFlowing = false;
    this.emit("pause");
    return this;
  });
  defMethod(nodeReadableProto, "isPaused", function () {
    return this._stream.flowing === false;
  });
  defMethod(nodeReadableProto, "pipe", function (dest, options) {
    var st = this._stream;
    st.pipes.push(dest);
    var self = this;
    function onData(chunk) {
      if (dest.write(chunk) === false) {
        self.pause();
        dest.once("drain", function () { self.resume(); });
      }
    }
    function onEnd() {
      if (!options || options.end !== false) dest.end();
    }
    this.on("data", onData);
    this.on("end", onEnd);
    dest.emit("pipe", this);
    this.resume();
    return dest;
  });
  defMethod(nodeReadableProto, "unpipe", function (dest) {
    var st = this._stream;
    st.pipes = dest ? st.pipes.filter(function (d) { return d !== dest; }) : [];
    if (dest) dest.emit("unpipe", this);
    return this;
  });
  defMethod(nodeReadableProto, "destroy", function (err) {
    var st = this._stream;
    if (st.destroyed) return this;
    st.destroyed = true;
    this.destroyed = true;
    var self = this;
    function finish(destroyErr) {
      queueTask(function () {
        if (destroyErr || err) {
          st.errored = destroyErr || err;
          self.emit("error", st.errored);
        }
        if (!st.closed) {
          st.closed = true;
          self.emit("close");
        }
      });
    }
    if (this._destroy) {
      try { this._destroy(err || null, finish); }
      catch (e) { finish(e); }
    } else finish(null);
    return this;
  });
  defMethod(nodeReadableProto, "_read", function () {});
  Object.defineProperty(nodeReadableProto, Symbol.asyncIterator, {
    value: function () {
      var stream = this;
      var iterator = {
        next: function () {
          return new Promise(function (resolve, reject) {
            function cleanup() {
              stream.removeListener("readable", onReadable);
              stream.removeListener("end", onEnd);
              stream.removeListener("error", onError);
            }
            function onReadable() {
              var chunk = stream.read();
              if (chunk !== null) {
                cleanup();
                resolve({ value: chunk, done: false });
              }
            }
            function onEnd() {
              cleanup();
              resolve({ value: undefined, done: true });
            }
            function onError(err) {
              cleanup();
              reject(err);
            }
            if (stream.readableEnded) {
              resolve({ value: undefined, done: true });
              return;
            }
            var chunk = stream.read();
            if (chunk !== null) {
              resolve({ value: chunk, done: false });
              return;
            }
            stream.on("readable", onReadable);
            stream.on("end", onEnd);
            stream.on("error", onError);
          });
        },
        return: function () {
          stream.destroy();
          return Promise.resolve({ value: undefined, done: true });
        }
      };
      iterator[Symbol.asyncIterator] = function () { return this; };
      return iterator;
    },
    writable: true, configurable: true
  });
  Readable.from = function (iterable, options) {
    options = options || {};
    // Node: object mode unless the iterable yields only
    // strings/Buffers; preserve numbers/objects as chunks.
    // Peek is impossible for generators, so default to
    // objectMode and let string/Buffer chunks pass through
    // the object-mode push path unchanged.
    if (options.objectMode === undefined)
      options = Object.assign({}, options, { objectMode: true });
    var stream = new Readable(options);
    var iterator;
    if (iterable && typeof iterable[Symbol.asyncIterator] === "function")
      iterator = iterable[Symbol.asyncIterator]();
    else if (iterable && typeof iterable[Symbol.iterator] === "function")
      iterator = iterable[Symbol.iterator]();
    else throw invalidArgType("iterable", "Iterable or AsyncIterable", iterable);
    var pulling = false;
    stream._read = function () {
      if (pulling) return;
      pulling = true;
      Promise.resolve(iterator.next()).then(function (result) {
        pulling = false;
        if (result.done) stream.push(null);
        else {
          var value = result.value;
          stream.push(value);
        }
      }, function (err) { stream.destroy(err); });
    };
    return stream;
  };
  Readable.toWeb = function (stream) {
    return new ReadableStream({
      pull: function (controller) {
        return new Promise(function (resolve) {
          var chunk = stream.read();
          if (chunk !== null) {
            controller.enqueue(Buffer.isBuffer(chunk)
              ? new Uint8ArrayCtor(bufferBytes(chunk)) : chunk);
            resolve();
            return;
          }
          function onReadable() {
            cleanup();
            var c = stream.read();
            if (c !== null)
              controller.enqueue(Buffer.isBuffer(c)
                ? new Uint8ArrayCtor(bufferBytes(c)) : c);
            resolve();
          }
          function onEnd() { cleanup(); controller.close(); resolve(); }
          function onError(err) { cleanup(); controller.error(err); resolve(); }
          function cleanup() {
            stream.removeListener("readable", onReadable);
            stream.removeListener("end", onEnd);
            stream.removeListener("error", onError);
          }
          stream.once("readable", onReadable);
          stream.once("end", onEnd);
          stream.once("error", onError);
        });
      },
      cancel: function () { stream.destroy(); }
    });
  };
  Readable.fromWeb = function (webStream) {
    var stream = new Readable();
    var reader = webStream.getReader();
    stream._read = function () {
      reader.read().then(function (result) {
        if (result.done) stream.push(null);
        else stream.push(Buffer.from(result.value));
      }, function (err) { stream.destroy(err); });
    };
    return stream;
  };

  function Writable(options) {
    EventEmitter.call(this);
    options = options || {};
    this._stream = streamState();
    this._stream.writable = true;
    this.writable = true;
    this.writableEnded = false;
    this.writableFinished = false;
    this.destroyed = false;
    this.writableHighWaterMark = options.highWaterMark || 16384;
    this.writableLength = 0;
    this.writableCorked = 0;
    if (options.write) this._write = options.write;
    if (options.final) this._final = options.final;
    if (options.destroy) this._destroy = options.destroy;
    if (options.decodeStrings === false)
      this._stream.decodeStrings = false;
  }
  var nodeWritableProto = Object.create(eventEmitterProto);
  iface("Writable", Writable, nodeWritableProto);
  Object.setPrototypeOf(Writable, EventEmitter);
  function writablePump(stream) {
    var st = stream._stream;
    if (st.writing || st.destroyed) return;
    var item = st.writeQueue.shift();
    if (!item) {
      stream.writableLength = 0;
      if (st.endCalled && !st.finished) {
        st.finished = true;
        var finish = function () {
          stream.writableFinished = true;
          stream.writable = false;
          queueTask(function () {
            stream.emit("finish");
            if (!st.closed) {
              st.closed = true;
              stream.emit("close");
            }
          });
          if (st.endCallback) st.endCallback();
        };
        if (stream._final) {
          try { stream._final(function (err) {
            if (err) stream.destroy(err);
            else finish();
          }); }
          catch (e) { stream.destroy(e); }
        } else finish();
      }
      return;
    }
    st.writing = true;
    stream.writableLength = st.writeQueue.reduce(function (n, q) {
      return n + (q.chunk && q.chunk.length ? q.chunk.length : 0);
    }, item.chunk && item.chunk.length ? item.chunk.length : 0);
    var called = false;
    function done(err) {
      if (called) return;
      called = true;
      st.writing = false;
      if (err) {
        if (item.callback) item.callback(err);
        stream.destroy(err);
        return;
      }
      if (item.callback) item.callback();
      if (!st.writeQueue.length && !st.endCalled)
        queueTask(function () { stream.emit("drain"); });
      writablePump(stream);
    }
    try {
      stream._write(item.chunk, item.encoding, done);
    } catch (e) {
      done(e);
    }
  }
  defMethod(nodeWritableProto, "write", function (chunk, encoding, callback) {
    if (typeof encoding === "function") {
      callback = encoding;
      encoding = undefined;
    }
    var st = this._stream;
    if (st.destroyed || st.endCalled) {
      var err = new Error("write after end");
      err.code = "ERR_STREAM_WRITE_AFTER_END";
      if (callback) queueTask(function () { callback(err); });
      else this.destroy(err);
      return false;
    }
    var buf = st.decodeStrings === false && typeof chunk === "string"
      ? chunk : chunkToBuffer(chunk, encoding);
    st.writeQueue.push({
      chunk: buf, encoding: encoding || "utf8", callback: callback
    });
    var self = this;
    if (!this.writableCorked)
      queueTask(function () { writablePump(self); });
    var queued = st.writeQueue.reduce(function (n, q) {
      return n + (q.chunk && q.chunk.length ? q.chunk.length : 0);
    }, 0);
    this.writableLength = queued;
    return queued < this.writableHighWaterMark;
  });
  defMethod(nodeWritableProto, "end", function (chunk, encoding, callback) {
    if (typeof chunk === "function") {
      callback = chunk;
      chunk = undefined;
    } else if (typeof encoding === "function") {
      callback = encoding;
      encoding = undefined;
    }
    var st = this._stream;
    if (chunk !== undefined && chunk !== null)
      this.write(chunk, encoding);
    if (!st.endCalled) {
      st.endCalled = true;
      this.writableEnded = true;
      st.endCallback = callback;
      var self = this;
      queueTask(function () { writablePump(self); });
    } else if (callback) {
      queueTask(callback);
    }
    return this;
  });
  defMethod(nodeWritableProto, "cork", function () {
    this.writableCorked++;
  });
  defMethod(nodeWritableProto, "uncork", function () {
    if (this.writableCorked > 0) this.writableCorked--;
    if (!this.writableCorked) {
      var self = this;
      queueTask(function () { writablePump(self); });
    }
  });
  defMethod(nodeWritableProto, "setDefaultEncoding", function () { return this; });
  defMethod(nodeWritableProto, "_write", function (chunk, encoding, callback) {
    callback(new Error("_write() is not implemented"));
  });
  defMethod(nodeWritableProto, "destroy", function (err) {
    var st = this._stream;
    if (st.destroyed) return this;
    st.destroyed = true;
    this.destroyed = true;
    this.writable = false;
    var self = this;
    function finish(destroyErr) {
      queueTask(function () {
        if (destroyErr || err) {
          st.errored = destroyErr || err;
          self.emit("error", st.errored);
        }
        if (!st.closed) {
          st.closed = true;
          self.emit("close");
        }
      });
    }
    if (this._destroy) {
      try { this._destroy(err || null, finish); }
      catch (e) { finish(e); }
    } else finish(null);
    return this;
  });

  function Duplex(options) {
    Readable.call(this, options);
    options = options || {};
    this._stream.writable = true;
    this.writable = true;
    this.writableEnded = false;
    this.writableFinished = false;
    this.writableHighWaterMark = options.highWaterMark || 16384;
    this.writableLength = 0;
    this.writableCorked = 0;
    if (options.write) this._write = options.write;
    if (options.final) this._final = options.final;
  }
  var duplexProto = Object.create(nodeReadableProto);
  iface("Duplex", Duplex, duplexProto);
  Object.setPrototypeOf(Duplex, Readable);
  ["write", "end", "cork", "uncork", "setDefaultEncoding"].forEach(function (name) {
    duplexProto[name] = nodeWritableProto[name];
  });
  duplexProto._write = nodeWritableProto._write;

  function Transform(options) {
    Duplex.call(this, options);
    options = options || {};
    if (options.transform) this._transform = options.transform;
    if (options.flush) this._flush = options.flush;
    var self = this;
    this._write = function (chunk, encoding, callback) {
      var called = false;
      function done(err, data) {
        if (called) return;
        called = true;
        if (data !== undefined && data !== null) self.push(data);
        callback(err || null);
      }
      try { self._transform(chunk, encoding, done); }
      catch (e) { done(e); }
    };
    this._final = function (callback) {
      var done = function (err, data) {
        if (data !== undefined && data !== null) self.push(data);
        self.push(null);
        callback(err || null);
      };
      if (self._flush) {
        try { self._flush(done); }
        catch (e) { done(e); }
      } else done(null);
    };
  }
  var transformNodeProto = Object.create(duplexProto);
  iface("Transform", Transform, transformNodeProto);
  Object.setPrototypeOf(Transform, Duplex);
  defMethod(transformNodeProto, "_transform", function (chunk, encoding, callback) {
    callback(null, chunk);
  });

  function PassThrough(options) { Transform.call(this, options); }
  var passThroughProto = Object.create(transformNodeProto);
  iface("PassThrough", PassThrough, passThroughProto);
  Object.setPrototypeOf(PassThrough, Transform);

  function streamFinished(stream, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    var done = false;
    function finish(err) {
      if (done) return;
      done = true;
      cleanup();
      callback(err || null);
    }
    function onEnd() { if (!stream.writable) finish(null); }
    function onFinish() { if (!stream.readable) finish(null); }
    function onError(err) { finish(err); }
    function onClose() {
      var st = stream._stream;
      finish(st && st.errored ? st.errored : null);
    }
    function cleanup() {
      stream.removeListener("end", onEnd);
      stream.removeListener("finish", onFinish);
      stream.removeListener("error", onError);
      stream.removeListener("close", onClose);
    }
    stream.on("end", onEnd);
    stream.on("finish", onFinish);
    stream.on("error", onError);
    stream.on("close", onClose);
    if (stream.readableEnded && !stream.writable) finish(null);
    else if (stream.writableFinished && !stream.readable) finish(null);
    return function () { cleanup(); };
  }
  function streamPipeline() {
    var args = [].slice.call(arguments);
    var callback = typeof args[args.length - 1] === "function"
      ? args.pop() : null;
    var streams = args.length === 1 && Array.isArray(args[0])
      ? args[0] : args;
    if (streams.length < 2)
      throw invalidArgValue("streams", streams, "must contain at least two streams");
    var done = false;
    function finish(err) {
      if (done) return;
      done = true;
      if (callback) callback(err || null);
    }
    streams.forEach(function (stream) {
      stream.on("error", function (err) {
        streams.forEach(function (s) {
          if (s !== stream && s.destroy) s.destroy();
        });
        finish(err);
      });
    });
    for (var i = 0; i < streams.length - 1; i++)
      streams[i].pipe(streams[i + 1]);
    var last = streams[streams.length - 1];
    last.on("finish", function () { finish(null); });
    last.on("end", function () { finish(null); });
    return last;
  }
  var streamModule = {
    Readable: Readable, Writable: Writable, Duplex: Duplex,
    Transform: Transform, PassThrough: PassThrough,
    Stream: Readable,
    pipeline: streamPipeline, finished: streamFinished,
    addAbortSignal: function (signal, stream) {
      if (signal) signal.addEventListener("abort", function () {
        stream.destroy(signal.reason);
      }, { once: true });
      return stream;
    },
    isReadable: function (s) { return !!(s && s.readable && s._stream); },
    isWritable: function (s) { return !!(s && s.writable && s._stream); },
    isDestroyed: function (s) { return !!(s && s.destroyed); },
    isErrored: function (s) { return !!(s && s._stream && s._stream.errored); },
    isDisturbed: function () { return false; },
    promises: null, // filled below
    web: null
  };
  streamModule.promises = {
    pipeline: function () {
      var args = [].slice.call(arguments);
      return new Promise(function (resolve, reject) {
        args.push(function (err) { err ? reject(err) : resolve(); });
        streamPipeline.apply(null, args);
      });
    },
    finished: function (stream, options) {
      return new Promise(function (resolve, reject) {
        streamFinished(stream, options, function (err) {
          err ? reject(err) : resolve();
        });
      });
    }
  };

  function Stream() { return Readable.apply(this, arguments); }
  Object.assign(Stream, streamModule);
  Stream.Stream = Stream;
  streamModule = Stream;

  // ---- setImmediate / clearImmediate ----
  var immediates = [];
  var nextImmediateId = 1;
  var immediateBrand = new WeakMap();
  function Immediate() { throw new TypeError("Immediate is not constructable"); }
  var immediateProto = {};
  iface("Immediate", Immediate, immediateProto);
  delete immediateProto[Symbol.toStringTag];
  ["ref", "unref", "hasRef"].forEach(function (name) {
    defMethod(immediateProto, name, function () {
      var rec = immediateBrand.get(this);
      if (!rec) throw new TypeError("Immediate.prototype." + name + ": illegal invocation");
      if (name === "ref") { rec.refd = true; return this; }
      if (name === "unref") { rec.refd = false; return this; }
      return rec.refd && !rec.cleared;
    });
  });
  function setImmediateFn(callback) {
    if (typeof callback !== "function")
      throw invalidArgType("callback", "function", callback);
    var rec = {
      id: nextImmediateId++, callback: callback,
      args: [].slice.call(arguments, 1), refd: true, cleared: false
    };
    immediates.push(rec);
    var obj = Object.create(immediateProto);
    immediateBrand.set(obj, rec);
    rec.obj = obj;
    return obj;
  }
  function clearImmediateFn(obj) {
    var rec = obj && typeof obj === "object" ? immediateBrand.get(obj) : null;
    if (rec) rec.cleared = true;
    else if (typeof obj === "number") {
      immediates.forEach(function (r) { if (r.id === obj) r.cleared = true; });
    }
  }

  // ---- process ----
  var processObj = new EventEmitter();
  var exitCodeValue = undefined;
  var exitEmitted = false;
  var beforeExitEmittedFor = -1;
  var loopGeneration = 0;
  var stdinActive = false;
  var stdinEnded = false;
  var watchedSignals = Object.create(null);
  var SIGNAL_NUMBERS = {
    SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGILL: 4, SIGTRAP: 5,
    SIGABRT: 6, SIGBUS: 7, SIGFPE: 8, SIGKILL: 9, SIGUSR1: 10,
    SIGSEGV: 11, SIGUSR2: 12, SIGPIPE: 13, SIGALRM: 14,
    SIGTERM: 15, SIGCHLD: 17, SIGCONT: 18, SIGSTOP: 19,
    SIGTSTP: 20, SIGTTIN: 21, SIGTTOU: 22, SIGURG: 23,
    SIGXCPU: 24, SIGXFSZ: 25, SIGVTALRM: 26, SIGPROF: 27,
    SIGWINCH: 28, SIGIO: 29, SIGPWR: 30, SIGSYS: 31
  };
  var SIGNAL_NAMES = {};
  Object.keys(SIGNAL_NUMBERS).forEach(function (name) {
    SIGNAL_NAMES[SIGNAL_NUMBERS[name]] = name;
  });
  function makeStdoutStream(fd) {
    var stream = new Writable({
      write: function (chunk, encoding, callback) {
        var bytes = Buffer.isBuffer(chunk) ? bufferBytes(chunk)
          : stringToBytes(String(chunk), normalizeEncoding(encoding));
        var written = host(9012, fd, bytesToB64(bytes), "");
        if (written < 0) callback(nodeError(-written, "write"));
        else callback();
      }
    });
    stream.fd = fd;
    stream.isTTY = nodeInfo.isTTY && nodeInfo.isTTY[fd] ? true : undefined;
    if (stream.isTTY) {
      stream.columns = nodeInfo.columns || 80;
      stream.rows = nodeInfo.rows || 24;
    }
    stream._isStdio = true;
    // Node stdout.end() is a no-op-ish; keep the fd open.
    stream.end = function (chunk, encoding, callback) {
      if (typeof chunk === "function") { callback = chunk; chunk = undefined; }
      if (chunk !== undefined && chunk !== null)
        this.write(chunk, encoding);
      if (callback) queueMicrotask(callback);
      return this;
    };
    return stream;
  }
  var stdinStream = new Readable();
  stdinStream.fd = 0;
  stdinStream.isTTY = nodeInfo.isTTY && nodeInfo.isTTY[0]
    ? true : undefined;
  stdinStream._isStdio = true;
  stdinStream._read = function () {
    stdinActive = true;
    loopSleepCapMs = 10;
  };
  var stdoutStream = makeStdoutStream(1);
  var stderrStream = makeStdoutStream(2);
  function pollStdin() {
    if (!stdinActive || stdinEnded) return false;
    var result = nodeHostJson(9013, 4096, "", "");
    if (result.data !== undefined) {
      var bytes = b64ToBytes(result.data);
      if (bytes.length) stdinStream.push(makeBuffer(bytes));
      return true;
    }
    if (result.eof) {
      stdinEnded = true;
      stdinActive = false;
      stdinStream.push(null);
      return true;
    }
    if (result.error) {
      stdinEnded = true;
      stdinActive = false;
      stdinStream.destroy(nodeError(result.error, "read"));
      return true;
    }
    return false; // would block
  }
  function emitProcessExit(code) {
    if (exitEmitted) return;
    exitEmitted = true;
    try { processObj.emit("exit", code); }
    catch (e) { /* exit handlers cannot change the outcome */ }
  }
  function processExit(code) {
    if (code !== undefined) exitCodeValue = code | 0;
    var finalCode = exitCodeValue === undefined ? 0 : exitCodeValue;
    emitProcessExit(finalCode);
    host(9011, finalCode);
  }
  var envStore = Object.create(null);
  (nodeInfo.env || []).forEach(function (pair) {
    envStore[stringOfB64(pair[0])] = stringOfB64(pair[1]);
  });
  var processEnv = new Proxy(envStore, {
    get: function (target, prop) {
      if (typeof prop === "string") return target[prop];
      return undefined;
    },
    set: function (target, prop, value) {
      target[prop] = String(value);
      host(9017, 1, b64OfString(prop), b64OfString(String(value)));
      return true;
    },
    deleteProperty: function (target, prop) {
      delete target[prop];
      host(9017, 0, b64OfString(prop), "");
      return true;
    },
    has: function (target, prop) { return prop in target; },
    ownKeys: function (target) { return Object.keys(target); },
    getOwnPropertyDescriptor: function (target, prop) {
      if (prop in target)
        return { value: target[prop], writable: true,
                 enumerable: true, configurable: true };
      return undefined;
    }
  });
  var scriptPath = nodeInfo.script ? infoString(nodeInfo.script) : null;
  var userArgs = (nodeInfo.args || []).map(infoString);
  var execPath = infoString(nodeInfo.execPath);
  processObj.argv = scriptPath
    ? [execPath, scriptPath].concat(userArgs)
    : [execPath].concat(userArgs);
  processObj.argv0 = execPath;
  processObj.execPath = execPath;
  processObj.execArgv = [];
  processObj.pid = nodeInfo.pid || 0;
  processObj.ppid = nodeInfo.ppid || 0;
  processObj.platform = nodeInfo.platform || "linux";
  processObj.arch = nodeInfo.arch || "x64";
  processObj.version = "v" + VERSION;
  // versions.node reports the tok-js version, not a Node
  // version: this runtime is Node-shaped, not Node.
  processObj.versions = {
    node: VERSION, tok: VERSION, modules: "0",
    v8: "0.0.0", uv: "0.0.0", zlib: "1", openssl: "0.0.0"
  };
  processObj.release = { name: "tok-js", sourceUrl: "", headersUrl: "" };
  processObj.config = { variables: {}, target_defaults: {} };
  processObj.features = {};
  processObj.env = processEnv;
  processObj.stdin = stdinStream;
  processObj.stdout = stdoutStream;
  processObj.stderr = stderrStream;
  processObj.title = scriptPath || "tok-js";
  processObj.connected = false;
  processObj.channel = undefined;
  defGetter(processObj, "exitCode", function () { return exitCodeValue; });
  Object.defineProperty(processObj, "exitCode", {
    get: function () { return exitCodeValue; },
    set: function (value) {
      exitCodeValue = value === undefined || value === null
        ? undefined : value | 0;
      host(9054, exitCodeValue === undefined ? 0 : exitCodeValue);
    },
    enumerable: true, configurable: true
  });
  processObj.exit = processExit;
  processObj.abort = function () {
    emitProcessExit(134);
    host(9055, 0);
  };
  var cwdValue = infoString(nodeInfo.cwd) || "/";
  processObj.cwd = function () { return cwdValue; };
  processObj.chdir = function (dir) {
    var target = pathModule.resolve(String(dir));
    var r = host(9016, 0, b64OfString(target), "");
    if (r < 0) throw nodeError(-r, "chdir", target);
    cwdValue = target;
  };
  processObj.nextTick = function (callback) {
    if (typeof callback !== "function")
      throw invalidArgType("callback", "function", callback);
    var args = [].slice.call(arguments, 1);
    // Engine nextTick queue drains before promise microtasks,
    // matching Node ordering within and across tasks.
    if (typeof queueNextTickFn === "function")
      queueNextTickFn.apply(null, [callback].concat(args));
    else
      queueMicrotask(function () { callback.apply(null, args); });
  };
  processObj.hrtime = function (previous) {
    var ns = host(9014, 0);
    var sec = Math.floor(ns / 1e9);
    var nsec = Math.floor(ns - sec * 1e9);
    if (previous) {
      sec -= previous[0];
      nsec -= previous[1];
      if (nsec < 0) { sec--; nsec += 1e9; }
    }
    return [sec, nsec];
  };
  processObj.hrtime.bigint = function () {
    return BigInt(Math.floor(host(9014, 0)));
  };
  processObj.memoryUsage = function () {
    var usage = nodeHostJson(9015, 0, "", "");
    return {
      rss: usage.rss || 0,
      heapTotal: usage.heapTotal || 0,
      heapUsed: usage.heapUsed || 0,
      external: 0, arrayBuffers: 0
    };
  };
  processObj.memoryUsage.rss = function () {
    return processObj.memoryUsage().rss;
  };
  processObj.cpuUsage = function (previous) {
    var usage = nodeHostJson(9015, 0, "", "");
    var result = { user: usage.user || 0, system: usage.system || 0 };
    if (previous) {
      result.user -= previous.user;
      result.system -= previous.system;
    }
    return result;
  };
  processObj.uptime = function () {
    return (nowUs() - startUs) / 1e6;
  };
  processObj.kill = function (pid, signal) {
    var sig = 15;
    if (typeof signal === "string") {
      sig = SIGNAL_NUMBERS[signal];
      if (sig === undefined)
        throw invalidArgValue("signal", signal, "must be a valid signal");
    } else if (typeof signal === "number") sig = signal;
    var r = host(9018, pid | 0, "", String(sig));
    if (r < 0) throw nodeError(-r, "kill");
    return true;
  };
  processObj.umask = function (mask) {
    if (mask === undefined) return host(9019, -1);
    var value = typeof mask === "string" ? parseInt(mask, 8) : mask | 0;
    return host(9019, value);
  };
  processObj.getuid = function () { return nodeInfo.uid; };
  processObj.geteuid = function () { return nodeInfo.uid; };
  processObj.getgid = function () { return nodeInfo.gid; };
  processObj.getegid = function () { return nodeInfo.gid; };
  processObj.getgroups = function () { return [nodeInfo.gid]; };
  processObj.emitWarning = function (warning, type, code) {
    var err = warning instanceof Error ? warning : new Error(String(warning));
    if (typeof type === "string") err.name = type;
    else if (type && typeof type === "object") {
      err.name = type.type || "Warning";
      if (type.code) err.code = type.code;
    } else if (!(warning instanceof Error)) err.name = "Warning";
    if (code) err.code = code;
    processObj.nextTick(function () {
      if (processObj.listenerCount("warning"))
        processObj.emit("warning", err);
      else {
        engineConsole.error("(tok-js:" + processObj.pid + ") " +
          (err.code ? "[" + err.code + "] " : "") +
          err.name + ": " + err.message);
        engineConsole.error("(Use `tok-js --trace-warnings ...` " +
          "to show where the warning was created)");
      }
    });
  };
  processObj.setMaxListeners = function (n) {
    EventEmitter.prototype.setMaxListeners.call(processObj, n);
    return processObj;
  };
  // Signal listeners: registering one arms the host handler;
  // the loop wrapper polls and emits. The listener keeps the
  // process alive, as in Node.
  var processOn = processObj.on.bind(processObj);
  var processOnce = processObj.once.bind(processObj);
  function armSignal(type) {
    var sig = SIGNAL_NUMBERS[type];
    if (sig !== undefined && !watchedSignals[type]) {
      watchedSignals[type] = sig;
      host(9052, sig);
      loopSleepCapMs = 20;
    }
  }
  processObj.on = processObj.addListener = function (type, listener) {
    armSignal(type);
    return processOn(type, listener);
  };
  processObj.once = function (type, listener) {
    armSignal(type);
    return processOnce(type, listener);
  };
  processObj.prependListener = function (type, listener) {
    armSignal(type);
    return EventEmitter.prototype.prependListener.call(processObj, type, listener);
  };
  processObj.binding = function () { throw notImplemented("process.binding"); };
  processObj.dlopen = function () { throw notImplemented("process.dlopen"); };
  processObj.send = undefined;
  processObj.disconnect = undefined;
  processObj.report = {
    getReport: function () { throw notImplemented("process.report"); }
  };
  processObj.sourceMapsEnabled = false;
  processObj.setSourceMapsEnabled = function (value) {
    processObj.sourceMapsEnabled = !!value;
  };
  processObj.allowedNodeEnvironmentFlags = new Set([
    "--trace-warnings", "--trace-deprecation", "--no-deprecation",
    "--throw-deprecation", "--pending-deprecation", "--trace-uncaught",
    "--trace-sync-io", "--trace-event-categories", "--trace-events-enabled",
    "--use-system-ca", "--experimental-vm-modules",
    "--experimental-fetch", "--enable-source-maps", "--no-warnings",
    "--max-old-space-size", "--max-semi-space-size", "--stack-trace-limit",
    "--conditions", "--input-type", "--eval", "--print", "--check",
    "--require", "--import", "--loader", "--experimental-loader",
    "--inspect", "--inspect-brk", "--inspect-port", "--title",
    "--unhandled-rejections", "--abort-on-uncaught-exception",
    "--preserve-symlinks", "--preserve-symlinks-main",
    "--experimental-specifier-resolution", "--experimental-json-modules",
    "--experimental-wasm-modules", "--experimental-top-level-await",
    "--experimental-repl-await", "--experimental-modules",
    "--experimental-policy", "--experimental-permission",
    "--experimental-test-coverage", "--test", "--watch", "--watch-path",
    "--env-file", "--env-file-if-exists", "--experimental-strip-types",
    "--experimental-transform-types", "--experimental-sqlite",
    "--experimental-ffi", "--experimental-vfs", "--tls-min-v1.0",
    "--tls-min-v1.1", "--tls-min-v1.2", "--tls-min-v1.3",
    "--tls-max-v1.2", "--tls-max-v1.3", "--tls-cipher-list",
    "--use-openssl-ca", "--use-bundled-ca", "--openssl-config",
    "--secure-heap", "--secure-heap-min", "--zero-fill-buffers",
    "--disable-proto", "--frozen-intrinsics", "--node-memory-debug",
    "--perf-basic-prof", "--perf-basic-prof-only-functions",
    "--perf-prof", "--perf-prof-unwinding-info", "--cpu-prof",
    "--cpu-prof-dir", "--cpu-prof-name", "--cpu-prof-interval",
    "--heap-prof", "--heap-prof-dir", "--heap-prof-name",
    "--heap-prof-interval", "--diagnostic-dir", "--report-uncaught-exception",
    "--report-on-fatalerror", "--report-on-signal", "--report-signal",
    "--report-directory", "--report-filename", "--report-compact",
    "--report-exclude-env", "--report-exclude-network",
    "--redirect-warnings", "--trace-env", "--trace-env-js-stack",
    "--trace-env-native-stack", "--trace-exit", "--trace-sigint",
    "--trace-tls", "--trace-atomics-wait", "--trace-promises",
    "--track-heap-objects", "--allow-fs-read", "--allow-fs-write",
    "--allow-child-process", "--allow-worker", "--allow-wasi",
    "--allow-addons", "--deny-fs-read", "--deny-fs-write",
    "--deny-child-process", "--deny-worker", "--deny-wasi",
    "--deny-addons", "--permission", "--permission-audit",
    "--experimental-permission-audit", "--no-addons",
    "--no-experimental-fetch", "--no-experimental-websocket",
    "--experimental-websocket", "--experimental-eventsource",
    "--experimental-broadcast-channel", "--experimental-worker",
    "--experimental-shadow-realm", "--experimental-import-meta-resolve",
    "--experimental-network-imports", "--experimental-wasm-stack-switching",
    "--experimental-detect-module", "--experimental-require-module",
    "--experimental-amaro", "--experimental-strip-types",
    "--no-experimental-strip-types", "--experimental-transform-types",
    "--no-experimental-transform-types", "--experimental-vm-modules",
    "--no-experimental-vm-modules", "--experimental-test-module-mocks",
    "--experimental-global-navigator", "--no-experimental-global-navigator",
    "--experimental-global-webcrypto", "--no-experimental-global-webcrypto",
    "--experimental-navigator", "--experimental-quic",
    "--experimental-udp", "--experimental-tcp", "--experimental-dgram",
    "--experimental-http2", "--experimental-http3", "--experimental-tls",
    "--experimental-dtls", "--experimental-quic-datagram",
    "--experimental-stream-iter", "--experimental-async-iterator",
    "--experimental-iterator-helpers", "--experimental-disposable",
    "--experimental-temporal", "--experimental-intl",
    "--experimental-icu", "--with-intl", "--without-intl",
    "--icu-data-dir", "--small-icu", "--full-icu", "--system-icu",
    "--v8-pool-size", "--v8-options", "--help", "--version",
    "--interactive", "--eval", "--print", "--check", "--require",
    "--import", "--loader", "--experimental-loader", "--title",
    "--input-type", "--conditions", "--trace-warnings"
  ]);
  processObj.loadEnvFile = function (path) {
    var file = path === undefined ? ".env" : String(path);
    var text = host(9090, 0, b64OfString(file), "", true);
    if (typeof text !== "string") {
      var err = new Error("ENOENT: no such file or directory, open '" +
        file + "'");
      err.code = "ENOENT"; err.syscall = "open"; err.path = file;
      throw err;
    }
    var seenInFile = Object.create(null);
    text.split(/\r?\n/).forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      if (trimmed.startsWith("export ")) trimmed = trimmed.slice(7).trim();
      var eq = trimmed.indexOf("=");
      if (eq < 0) return;
      var key = trimmed.slice(0, eq).trim();
      var value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'")))
        value = value.slice(1, -1);
      if (!(key in processObj.env) || seenInFile[key])
        processObj.env[key] = value;
      seenInFile[key] = true;
    });
  };
  processObj.getBuiltinModule = function (id) {
    var name = String(id);
    if (name.startsWith("node:")) name = name.slice(5);
    return nodeBuiltins[name];
  };
  // uncaughtException / unhandledRejection interception
  nodeUncaughtHook = function (error) {
    if (processObj.listenerCount("uncaughtException")) {
      processObj.emit("uncaughtException", error, "uncaughtException");
      return true;
    }
    if (processObj.listenerCount("uncaughtExceptionMonitor"))
      processObj.emit("uncaughtExceptionMonitor", error, "uncaughtException");
    return false;
  };
  nodeRejectionHook = function (reason, promise) {
    if (processObj.listenerCount("unhandledRejection")) {
      processObj.emit("unhandledRejection", reason, promise);
      return true;
    }
    return false;
  };

  // ---- util ----
  function utilFormat() {
    return formatArgs([].slice.call(arguments));
  }
  function utilInspect(value, options) {
    var depth = 2, hidden = false;
    if (options && typeof options === "object") {
      if (options.depth === null) depth = Infinity;
      else if (typeof options.depth === "number")
        depth = options.depth;
      hidden = !!options.showHidden;
    }
    return inspect(value, depth, hidden, options);
  }
  utilInspect.custom = Symbol.for("nodejs.util.inspect.custom");
  utilInspect.colors = {
    reset: [0, 0], bold: [1, 22], dim: [2, 22],
    italic: [3, 23], underline: [4, 24], blink: [5, 25],
    inverse: [7, 27], hidden: [8, 28], strikethrough: [9, 29],
    doubleunderline: [21, 24], black: [30, 39], red: [31, 39],
    green: [32, 39], yellow: [33, 39], blue: [34, 39],
    magenta: [35, 39], cyan: [36, 39], white: [37, 39],
    bgBlack: [40, 49], bgRed: [41, 49], bgGreen: [42, 49],
    bgYellow: [43, 49], bgBlue: [44, 49], bgMagenta: [45, 49],
    bgCyan: [46, 49], bgWhite: [47, 49], framed: [51, 54],
    overlined: [53, 55], gray: [90, 39], redBright: [91, 39],
    greenBright: [92, 39], yellowBright: [93, 39],
    blueBright: [94, 39], magentaBright: [95, 39],
    cyanBright: [96, 39], whiteBright: [97, 39],
    bgGray: [100, 49], bgRedBright: [101, 49],
    bgGreenBright: [102, 49], bgYellowBright: [103, 49],
    bgBlueBright: [104, 49], bgMagentaBright: [105, 49],
    bgCyanBright: [106, 49], bgWhiteBright: [107, 49]
  };
  utilInspect.styles = {
    special: "cyan", number: "yellow", bigint: "yellow",
    boolean: "yellow", undefined: "grey", null: "bold",
    string: "green", symbol: "green", date: "magenta",
    regexp: "red", module: "underline"
  };
  utilInspect.defaultOptions = {
    showHidden: false, depth: 2, colors: false,
    customInspect: true, showProxy: false, maxArrayLength: 100,
    maxStringLength: 10000, breakLength: 80, compact: 3,
    sorted: false, getters: false, numericSeparator: false
  };
  function utilPromisify(fn) {
    if (typeof fn !== "function")
      throw invalidArgType("fn", "function", fn);
    if (fn[utilPromisify.custom]) return fn[utilPromisify.custom];
    function promisified() {
      var self = this;
      var args = [].slice.call(arguments);
      return new Promise(function (resolve, reject) {
        args.push(function (err, value) {
          if (err) reject(err);
          else resolve(value);
        });
        fn.apply(self, args);
      });
    }
    promisified[utilPromisify.custom] = promisified;
    return promisified;
  }
  utilPromisify.custom = Symbol.for("nodejs.util.promisify.custom");
  function utilCallbackify(fn) {
    return function () {
      var args = [].slice.call(arguments);
      var callback = args.pop();
      fn.apply(this, args).then(function (value) {
        queueMicrotask(function () { callback(null, value); });
      }, function (err) {
        queueMicrotask(function () { callback(err); });
      });
    };
  }
  function utilTypes() {}
  var utilTypesObj = {
    isDate: function (v) { return v instanceof Date; },
    isRegExp: function (v) { return v instanceof RegExp; },
    isNativeError: function (v) { return v instanceof Error; },
    isPromise: function (v) {
      return !!v && typeof v.then === "function" &&
        Object.prototype.toString.call(v) === "[object Promise]";
    },
    isMap: function (v) { return v instanceof Map; },
    isSet: function (v) { return v instanceof Set; },
    isWeakMap: function (v) { return v instanceof WeakMap; },
    isWeakSet: function (v) { return v instanceof WeakSet; },
    isArrayBuffer: function (v) { return isArrayBuffer(v); },
    isTypedArray: function (v) { return isTypedArray(v); },
    isUint8Array: function (v) {
      return isTypedArray(v) && v[Symbol.toStringTag] === "Uint8Array";
    },
    isDataView: function (v) { return dataViewBrand.has(v); },
    isProxy: function (v) {
      return typeof isProxyFn === "function" && isProxyFn(v);
    },
    isArgumentsObject: function (v) {
      return Object.prototype.toString.call(v) === "[object Arguments]";
    },
    isBoxedPrimitive: function (v) {
      return v instanceof String || v instanceof Number ||
        v instanceof Boolean;
    },
    isNumberObject: function (v) { return v instanceof Number; },
    isStringObject: function (v) { return v instanceof String; },
    isBooleanObject: function (v) { return v instanceof Boolean; },
    isSymbolObject: function (v) { return typeof v === "object" && v !== null && Object.prototype.toString.call(v) === "[object Symbol]"; },
    isBigIntObject: function (v) { return typeof v === "object" && v !== null && Object.prototype.toString.call(v) === "[object BigInt]"; },
    isAsyncFunction: function (v) {
      return typeof v === "function" &&
        Object.prototype.toString.call(v) === "[object AsyncFunction]";
    },
    isGeneratorFunction: function (v) {
      return typeof v === "function" &&
        Object.prototype.toString.call(v) === "[object GeneratorFunction]";
    },
    isExternal: function () { return false; },
    isModuleNamespaceObject: function (v) {
      return !!v && v[Symbol.toStringTag] === "Module";
    },
    isAnyArrayBuffer: function (v) { return isArrayBuffer(v); },
    isArrayBufferView: function (v) {
      return isTypedArray(v) || dataViewBrand.has(v);
    }
  };
  ["Int8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array",
   "Int32Array", "Uint32Array", "Float16Array", "Float32Array",
   "Float64Array",
   "BigInt64Array", "BigUint64Array"].forEach(function (name) {
    utilTypesObj["is" + name] = function (v) {
      return isTypedArray(v) && v[Symbol.toStringTag] === name;
    };
  });
  var utilModule = {
    format: utilFormat,
    formatWithOptions: function (options) {
      return formatArgs([].slice.call(arguments, 1), options);
    },
    inspect: utilInspect,
    promisify: utilPromisify,
    callbackify: utilCallbackify,
    types: utilTypesObj,
    deprecate: function (fn, message) {
      var warned = false;
      return function () {
        if (!warned) {
          warned = true;
          processObj.emitWarning(message, "DeprecationWarning");
        }
        return fn.apply(this, arguments);
      };
    },
    debuglog: function () {
      function log() {}
      log.enabled = false;
      return log;
    },
    debug: null,
    inherits: function (ctor, superCtor) {
      Object.setPrototypeOf(ctor, superCtor);
      Object.setPrototypeOf(ctor.prototype, superCtor.prototype);
    },
    TextEncoder: TextEncoder,
    TextDecoder: TextDecoder,
    isDeepStrictEqual: function (a, b) { return deepStrictEqual(a, b); },
    parseArgs: function (config) {
      config = config || {};
      var args = config.args || processObj.argv.slice(2);
      var options = config.options || {};
      var values = Object.create(null), positionals = [];
      var shortMap = {};
      Object.keys(options).forEach(function (name) {
        var opt = options[name] || {};
        if (opt.short) shortMap[opt.short] = name;
      });
      // a single-character option name is its own short form
      // unless another option explicitly claims that short
      Object.keys(options).forEach(function (name) {
        if (name.length === 1 && !shortMap[name])
          shortMap[name] = name;
      });
      function setValue(name, value) {
        var opt = options[name] || {};
        if (opt.multiple) {
          if (!Array.isArray(values[name])) values[name] = [];
          values[name].push(value);
        } else values[name] = value;
      }
      function unknown(name, isShort) {
        if (config.strict === false) return;
        var err = new TypeError("Unknown option '" +
          (isShort ? "-" : "--") + name + "'");
        err.code = "ERR_PARSE_ARGS_UNKNOWN_OPTION";
        throw err;
      }
      for (var i = 0; i < args.length; i++) {
        var arg = String(args[i]);
        if (arg === "--") {
          positionals = positionals.concat(args.slice(i + 1).map(String));
          break;
        }
        if (arg.startsWith("--") && arg.length > 2) {
          var body = arg.slice(2), eq = body.indexOf("=");
          var name = eq >= 0 ? body.slice(0, eq) : body;
          var inline = eq >= 0 ? body.slice(eq + 1) : undefined;
          if (!options[name]) { unknown(name); continue; }
          if (options[name].type === "boolean") {
            setValue(name, inline === undefined ? true
              : inline !== "false");
          } else {
            var value = inline;
            if (value === undefined) {
              if (i + 1 >= args.length) {
                var merr = new TypeError("Option '--" + name +
                  "' argument missing");
                merr.code = "ERR_PARSE_ARGS_INVALID_OPTION_VALUE";
                throw merr;
              }
              value = String(args[++i]);
            }
            setValue(name, value);
          }
        } else if (arg.startsWith("-") && arg.length > 1 &&
                   arg !== "-") {
          var chars = arg.slice(1);
          for (var j = 0; j < chars.length; j++) {
            var shortName = shortMap[chars[j]];
            if (!shortName) { unknown(chars[j], true); continue; }
            if (options[shortName].type === "boolean") {
              setValue(shortName, true);
            } else {
              var rest = chars.slice(j + 1);
              if (rest.startsWith("=")) rest = rest.slice(1);
              if (!rest) {
                if (i + 1 >= args.length) {
                  var serr = new TypeError("Option '-" + chars[j] +
                    "' argument missing");
                  serr.code = "ERR_PARSE_ARGS_INVALID_OPTION_VALUE";
                  throw serr;
                }
                rest = String(args[++i]);
              }
              setValue(shortName, rest);
              break;
            }
          }
        } else positionals.push(arg);
      }
      if (positionals.length && config.allowPositionals === false) {
        var perr = new TypeError("Unexpected positional argument '" +
          positionals[0] + "'");
        perr.code = "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL";
        throw perr;
      }
      Object.keys(options).forEach(function (name) {
        if (options[name].default !== undefined &&
            !(name in values))
          values[name] = options[name].default;
      });
      return { values: values, positionals: positionals };
    },
    getCallSites: function (frameCount) {
      var count = frameCount === undefined ? 10 : Number(frameCount);
      var stack = "";
      try { throw new Error(); } catch (e) { stack = e.stack || ""; }
      var lines = String(stack).split("\n").slice(1);
      var sites = [];
      for (var i = 0; i < lines.length && sites.length < count; i++) {
        var line = lines[i].trim();
        var match = line.match(/^(?:at\s+)?([^\s(]+)?\s*\(?([^:()]+):(\d+)(?::(\d+))?\)?$/);
        sites.push({
          functionName: match && match[1] ? match[1] : "",
          scriptName: match && match[2] ? match[2] : "tok-js",
          lineNumber: match ? Number(match[3]) : 1,
          columnNumber: match && match[4] ? Number(match[4]) : 1
        });
      }
      while (sites.length < count)
        sites.push({ functionName: "", scriptName: "tok-js",
                     lineNumber: 1, columnNumber: 1 });
      return sites;
    },
    styleText: function (format, text) { return String(text); },
    stripVTControlCharacters: function (str) {
      return String(str).replace(/\x1b\[[0-9;]*m/g, "");
    },
    toUSVString: function (str) { return String(str); },
    getSystemErrorName: function (err) {
      return ERRNO_NAMES[Math.abs(err)] || "Unknown system error";
    },
    getSystemErrorMessage: function (err) {
      return ERRNO_NAMES[Math.abs(err)] || "Unknown system error";
    },
    getSystemErrorMap: function () {
      var map = new Map();
      Object.keys(ERRNO_NAMES).forEach(function (code) {
        map.set(-Number(code), [ERRNO_NAMES[code], ERRNO_NAMES[code]]);
      });
      return map;
    },
    transferableAbortSignal: function (signal) { return signal; },
    transferableAbortController: function (controller) { return controller; },
    aborted: function (signal) {
      return new Promise(function (resolve) {
        if (signal.aborted) resolve();
        else signal.addEventListener("abort", resolve, { once: true });
      });
    },
    _extend: function (target, source) {
      return Object.assign(target, source);
    }
  };
  utilModule.debug = utilModule.debuglog;
  function deepStrictEqual(a, b, seen) {
    if (sameValue(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" ||
        a === null || b === null) return false;
    seen = seen || [];
    for (var s = 0; s < seen.length; s++)
      if (seen[s][0] === a) return seen[s][1] === b;
    seen.push([a, b]);
    try {
      return deepStrictEqualInner(a, b, seen);
    } finally {
      seen.pop();
    }
  }
  function deepStrictEqualInner(a, b, seen) {
    if (a instanceof WeakMap || b instanceof WeakMap ||
        a instanceof WeakSet || b instanceof WeakSet)
      return false;
    if (Object.prototype.toString.call(a) === "[object Promise]" ||
        Object.prototype.toString.call(b) === "[object Promise]")
      return false;
    if (Buffer.isBuffer(a) || Buffer.isBuffer(b))
      return Buffer.isBuffer(a) && Buffer.isBuffer(b) &&
        Buffer.compare(a, b) === 0 &&
        deepStrictKeys(a, b, seen, true);
    if (isTypedArray(a) || isTypedArray(b)) {
      if (!isTypedArray(a) || !isTypedArray(b) ||
          a.length !== b.length ||
          a[Symbol.toStringTag] !== b[Symbol.toStringTag])
        return false;
      for (var i = 0; i < a.length; i++)
        if (!sameValue(a[i], b[i])) return false;
      return true;
    }
    if (isArrayBuffer(a) || isArrayBuffer(b)) {
      if (!isArrayBuffer(a) || !isArrayBuffer(b) ||
          a.byteLength !== b.byteLength) return false;
      var ua = new Uint8ArrayCtor(a), ub = new Uint8ArrayCtor(b);
      for (var j = 0; j < ua.length; j++)
        if (ua[j] !== ub[j]) return false;
      return true;
    }
    if (dataViewBrand.has(a) || dataViewBrand.has(b)) {
      if (!dataViewBrand.has(a) || !dataViewBrand.has(b) ||
          a.byteLength !== b.byteLength) return false;
      for (var k = 0; k < a.byteLength; k++)
        if (a.getUint8(k) !== b.getUint8(k)) return false;
      return true;
    }
    if (a instanceof Date || b instanceof Date)
      return a instanceof Date && b instanceof Date &&
        sameValue(a.getTime(), b.getTime());
    if (a instanceof RegExp || b instanceof RegExp)
      return a instanceof RegExp && b instanceof RegExp &&
        a.source === b.source && a.flags === b.flags &&
        a.lastIndex === b.lastIndex;
    if (a instanceof Error || b instanceof Error) {
      if (!(a instanceof Error) || !(b instanceof Error) ||
          a.name !== b.name || a.message !== b.message ||
          Object.getPrototypeOf(a) !== Object.getPrototypeOf(b))
        return false;
      return deepStrictKeys(a, b, seen, false);
    }
    if (a instanceof Map || b instanceof Map) {
      if (!(a instanceof Map) || !(b instanceof Map) ||
          a.size !== b.size) return false;
      var bEntries = Array.from(b.entries());
      var mapOk = true;
      a.forEach(function (value, key) {
        if (!mapOk) return;
        var found = -1;
        for (var m = 0; m < bEntries.length; m++) {
          if (deepStrictEqual(key, bEntries[m][0], seen) &&
              deepStrictEqual(value, bEntries[m][1], seen)) {
            found = m; break;
          }
        }
        if (found < 0) mapOk = false;
        else bEntries.splice(found, 1);
      });
      return mapOk;
    }
    if (a instanceof Set || b instanceof Set) {
      if (!(a instanceof Set) || !(b instanceof Set) ||
          a.size !== b.size) return false;
      var bValues = Array.from(b.values());
      var setOk = true;
      a.forEach(function (value) {
        if (!setOk) return;
        var found = -1;
        for (var m = 0; m < bValues.length; m++)
          if (deepStrictEqual(value, bValues[m], seen)) {
            found = m; break;
          }
        if (found < 0) setOk = false;
        else bValues.splice(found, 1);
      });
      return setOk;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b))
      return false;
    // Boxed primitives compare by wrapped value.
    var tagA = Object.prototype.toString.call(a);
    if (tagA !== Object.prototype.toString.call(b) &&
        (tagA === "[object Number]" || tagA === "[object String]" ||
         tagA === "[object Boolean]" || tagA === "[object BigInt]" ||
         tagA === "[object Symbol]")) return false;
    if (tagA === "[object Number]" || tagA === "[object String]" ||
        tagA === "[object Boolean]" || tagA === "[object BigInt]" ||
        tagA === "[object Symbol]")
      if (!sameValue(a.valueOf(), b.valueOf())) return false;
    return deepStrictKeys(a, b, seen, false);
  }
  function deepStrictKeys(a, b, seen, skipIndices) {
    var keysA = Object.keys(a), keysB = Object.keys(b);
    if (skipIndices) {
      keysA = keysA.filter(function (key) {
        return !/^(0|[1-9][0-9]*)$/.test(key);
      });
      keysB = keysB.filter(function (key) {
        return !/^(0|[1-9][0-9]*)$/.test(key);
      });
    }
    if (keysA.length !== keysB.length) return false;
    var symsA = Object.getOwnPropertySymbols(a).filter(
      function (sym) {
        return Object.getOwnPropertyDescriptor(a, sym).enumerable;
      });
    var symsB = Object.getOwnPropertySymbols(b).filter(
      function (sym) {
        return Object.getOwnPropertyDescriptor(b, sym).enumerable;
      });
    if (symsA.length !== symsB.length) return false;
    return keysA.every(function (key) {
      return Object.prototype.hasOwnProperty.call(b, key) &&
        deepStrictEqual(a[key], b[key], seen);
    }) && symsA.every(function (sym) {
      return Object.prototype.hasOwnProperty.call(b, sym) &&
        deepStrictEqual(a[sym], b[sym], seen);
    });
  }
  // ---- os ----
  function freshNodeInfo() {
    var info = nodeHostJson(9010, 0, "", "");
    return info.error ? nodeInfo : info;
  }
  var osModule = {
    platform: function () { return processObj.platform; },
    arch: function () { return processObj.arch; },
    type: function () { return infoString(nodeInfo.type) || "Linux"; },
    release: function () { return infoString(nodeInfo.release); },
    version: function () {
      return infoString(nodeInfo.type) + " " +
        infoString(nodeInfo.release);
    },
    machine: function () { return infoString(nodeInfo.machine); },
    hostname: function () { return infoString(nodeInfo.hostname); },
    homedir: function () { return infoString(nodeInfo.homedir); },
    tmpdir: function () {
      return processEnv.TMPDIR || infoString(nodeInfo.tmpdir) || "/tmp";
    },
    totalmem: function () { return freshNodeInfo().totalmem || 0; },
    freemem: function () { return freshNodeInfo().freemem || 0; },
    uptime: function () { return freshNodeInfo().uptime || 0; },
    loadavg: function () { return freshNodeInfo().loadavg || [0, 0, 0]; },
    cpus: function () {
      return (nodeInfo.cpus || []).map(function (cpu) {
        return {
          model: infoString(cpu.model), speed: cpu.speed || 0,
          times: cpu.times
        };
      });
    },
    availableParallelism: function () {
      return (nodeInfo.cpus || []).length || 1;
    },
    endianness: function () { return "LE"; },
    devNull: "/dev/null",
    EOL: "\n",
    userInfo: function () {
      return {
        username: infoString(nodeInfo.username),
        uid: nodeInfo.uid, gid: nodeInfo.gid,
        shell: infoString(nodeInfo.shell) || null,
        homedir: infoString(nodeInfo.homedir)
      };
    },
    networkInterfaces: function () {
      var result = nodeHostJson(9051, 0, "", "");
      var out = {};
      if (result.ifaces) {
        Object.keys(result.ifaces).forEach(function (name) {
          out[name] = result.ifaces[name].map(function (entry) {
            return {
              address: entry[0],
              family: entry[1] === 4 ? "IPv4" : "IPv6",
              netmask: entry[2],
              internal: !!entry[3],
              mac: "00:00:00:00:00:00",
              cidr: null
            };
          });
        });
      }
      return out;
    },
    constants: {
      signals: SIGNAL_NUMBERS,
      errno: {
        EPERM: 1, ENOENT: 2, ESRCH: 3, EINTR: 4, EIO: 5,
        ENXIO: 6, EBADF: 9, EAGAIN: 11, ENOMEM: 12, EACCES: 13,
        EFAULT: 14, EBUSY: 16, EEXIST: 17, EXDEV: 18, ENODEV: 19,
        ENOTDIR: 20, EISDIR: 21, EINVAL: 22, EMFILE: 24,
        EFBIG: 27, ENOSPC: 28, ESPIPE: 29, EROFS: 30,
        EMLINK: 31, EPIPE: 32, ENAMETOOLONG: 36, ENOTEMPTY: 39,
        ELOOP: 40, ENOTSUP: 95, ETIMEDOUT: 110, ECONNREFUSED: 111
      },
      priority: {
        PRIORITY_LOW: 19, PRIORITY_BELOW_NORMAL: 10,
        PRIORITY_NORMAL: 0, PRIORITY_ABOVE_NORMAL: -7,
        PRIORITY_HIGH: -14, PRIORITY_HIGHEST: -20
      }
    },
    getPriority: function () { return 0; },
    setPriority: function () { throw notImplemented("os.setPriority"); }
  };

  // ---- fs ----
  function fsPathArg(p) {
    if (typeof p === "string") return p;
    if (p instanceof URL) return fileURLToPath(p);
    if (Buffer.isBuffer(p)) return p.toString();
    throw invalidArgType("path", "string, Buffer, or URL", p);
  }
  function resolveFsPath(p) {
    return pathModule.resolve(fsPathArg(p));
  }
  var STAT_KINDS = ["isFile", "isDirectory", "isSymbolicLink",
    "isFIFO", "isSocket", "isBlockDevice", "isCharacterDevice"];
  function Stats(raw, bigint) {
    var conv = bigint
      ? function (v) { return BigInt(Math.round(v || 0)); }
      : function (v) { return v; };
    this.dev = conv(raw.dev); this.ino = conv(raw.ino);
    this.mode = conv(raw.mode);
    this.nlink = conv(raw.nlink); this.uid = conv(raw.uid);
    this.gid = conv(raw.gid);
    this.rdev = conv(raw.rdev); this.size = conv(raw.size);
    this.blksize = conv(raw.blksize); this.blocks = conv(raw.blocks);
    this.atimeMs = conv(raw.atimeMs); this.mtimeMs = conv(raw.mtimeMs);
    this.ctimeMs = conv(raw.ctimeMs);
    this.birthtimeMs = conv(raw.birthtimeMs);
    if (bigint) {
      this.atimeNs = BigInt(Math.round((raw.atimeMs || 0) * 1e6));
      this.mtimeNs = BigInt(Math.round((raw.mtimeMs || 0) * 1e6));
      this.ctimeNs = BigInt(Math.round((raw.ctimeMs || 0) * 1e6));
      this.birthtimeNs =
        BigInt(Math.round((raw.birthtimeMs || 0) * 1e6));
    }
    this.atime = new Date(raw.atimeMs);
    this.mtime = new Date(raw.mtimeMs);
    this.ctime = new Date(raw.ctimeMs);
    this.birthtime = new Date(raw.birthtimeMs);
    this._kind = raw.kind;
  }
  var statsProto = {};
  iface("Stats", Stats, statsProto);
  STAT_KINDS.forEach(function (name, i) {
    defMethod(statsProto, name, function () {
      return this._kind === i + 1;
    });
  });
  function Dirent(name, kind, parentPath) {
    this.name = name;
    this.parentPath = parentPath;
    this.path = parentPath;
    this._kind = kind;
  }
  var direntProto = {};
  iface("Dirent", Dirent, direntProto);
  STAT_KINDS.forEach(function (name, i) {
    defMethod(direntProto, name, function () {
      return this._kind === i + 1;
    });
  });
  function statSyncInternal(path, follow) {
    var result = nodeHostJson(9020, follow ? 1 : 0,
      b64OfString(path), "");
    if (result.error) return null;
    return new Stats(result);
  }
  function fsStatSync(path, follow, syscall, options) {
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9020, follow ? 1 : 0,
      b64OfString(resolved), "");
    throwIfError(result, syscall, path);
    return new Stats(result, !!(options && options.bigint));
  }
  function readFileSyncInternal(path) {
    var result = nodeHostJson(9021, 0, b64OfString(path), "");
    if (result.error) return null;
    return makeBuffer(b64ToBytes(result.data));
  }
  // RT6: module sources cross as raw text (host op 9090).
  // The b64 -> byte-array -> Buffer -> toString path held
  // several boxed copies and OOM'd on React-sized sources
  // (react-dom-client.production.js is 536KB). Text only:
  // fs binary reads keep the exact b64 path above.
  function readTextFileInternal(path) {
    var text = host(9090, 0, b64OfString(path), "", true);
    return typeof text === "string" ? text : null;
  }
  function parseWriteOptions(options) {
    var opts = { encoding: "utf8", mode: 0o666, flag: "w" };
    if (typeof options === "string") opts.encoding = options;
    else if (options && typeof options === "object") {
      if (options.encoding) opts.encoding = options.encoding;
      if (options.mode !== undefined) opts.mode = options.mode;
      if (options.flag) opts.flag = options.flag;
    }
    return opts;
  }
  function writeFlagCode(flag) {
    return { w: 0, a: 1, wx: 2, ax: 3, "r+": 4 }[flag];
  }
  function dataToBytes(data, encoding) {
    if (typeof data === "string")
      return stringToBytes(data, normalizeEncoding(encoding));
    if (isTypedArray(data) || isArrayBuffer(data) ||
        dataViewBrand.has(data))
      return toBytes(data, "fs.writeFile");
    throw invalidArgType("data", "string or Buffer", data);
  }
  function fsWriteFileSync(path, data, options, append) {
    var opts = parseWriteOptions(options);
    if (append && !options) opts.flag = "a";
    if (append && options && typeof options === "object" && !options.flag)
      opts.flag = "a";
    var code = writeFlagCode(opts.flag);
    if (code === undefined) {
      // fall back to open/write/close for exotic flags
      var fd = fsOpenSync(path, opts.flag, opts.mode);
      try {
        var bytes = dataToBytes(data, opts.encoding);
        fsWriteSync(fd, makeBuffer(bytes));
      } finally { fsCloseSync(fd); }
      return;
    }
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9022,
      code | ((opts.mode & 0o7777) << 4),
      b64OfString(resolved),
      bytesToB64(dataToBytes(data, opts.encoding)));
    throwIfError(result, "open", path);
  }
  function fsOpenSync(path, flags, mode) {
    if (typeof flags === "number") {
      var err = notImplemented("fs.open with numeric flags");
      throw err;
    }
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9038,
      mode === undefined ? 0o666 : mode,
      b64OfString(resolved), flags || "r");
    throwIfError(result, "open", path);
    return result.fd;
  }
  function fsCloseSync(fd) {
    var result = nodeHostJson(9041, fd, "", "");
    throwIfError(result, "close");
  }
  function fsReadSync(fd, buffer, offset, length, position) {
    // fs.readSync(fd, buffer, offset, length, position)
    // fs.readSync(fd, buffer, options)
    if (offset && typeof offset === "object") {
      var opts = offset;
      offset = opts.offset || 0;
      length = opts.length === undefined
        ? buffer.length - offset : opts.length;
      position = opts.position === undefined ? null : opts.position;
    }
    if (offset === undefined) offset = 0;
    if (length === undefined) length = buffer.length - offset;
    var result = nodeHostJson(9039, fd, "",
      JSON.stringify([length, position === null ||
        position === undefined ? -1 : position]));
    throwIfError(result, "read");
    var bytes = b64ToBytes(result.data);
    for (var i = 0; i < bytes.length; i++)
      buffer[offset + i] = bytes[i];
    return result.bytesRead;
  }
  function fsWriteSync(fd, buffer, offset, length, position) {
    var bytes;
    if (typeof buffer === "string") {
      var encoding = typeof offset === "string" ? offset : "utf8";
      bytes = stringToBytes(buffer, normalizeEncoding(encoding));
      position = typeof length === "number" ? length : null;
    } else {
      if (offset && typeof offset === "object") {
        var opts = offset;
        offset = opts.offset || 0;
        length = opts.length;
        position = opts.position;
      }
      var all = bufferBytes(buffer);
      var from = offset || 0;
      var to = length === undefined ? all.length : from + length;
      bytes = all.slice(from, to);
    }
    var result = nodeHostJson(9040, fd, bytesToB64(bytes),
      String(position === null || position === undefined ? -1 : position));
    throwIfError(result, "write");
    return result.bytes;
  }
  function fsReaddirSync(path, options) {
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9023, 0, b64OfString(resolved), "");
    throwIfError(result, "scandir", path);
    var entries = result.entries.map(function (entry) {
      return { name: stringOfB64(entry[0]), kind: entry[1] };
    });
    entries.sort(function (a, b) {
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    if (options && options.withFileTypes)
      return entries.map(function (entry) {
        return new Dirent(entry.name, entry.kind, resolved);
      });
    if (options && options.encoding === "buffer")
      return entries.map(function (entry) { return Buffer.from(entry.name); });
    return entries.map(function (entry) { return entry.name; });
  }
  function fsMkdirSync(path, options) {
    var opts = typeof options === "object" && options !== null
      ? options : { mode: options };
    var resolved = resolveFsPath(path);
    if (opts.recursive) {
      var parts = resolved.split("/").filter(Boolean);
      var current = "";
      var firstCreated = undefined;
      for (var i = 0; i < parts.length; i++) {
        current += "/" + parts[i];
        var existing = statSyncInternal(current, true);
        if (existing) {
          if (!existing.isDirectory())
            throw nodeError(20, "mkdir", path);
          continue;
        }
        var result = nodeHostJson(9024, opts.mode || 0o777,
          b64OfString(current), "");
        throwIfError(result, "mkdir", path);
        if (firstCreated === undefined) firstCreated = current;
      }
      return firstCreated;
    }
    var single = nodeHostJson(9024, opts.mode || 0o777,
      b64OfString(resolved), "");
    throwIfError(single, "mkdir", path);
    return undefined;
  }
  function fsRmSync(path, options) {
    var opts = options || {};
    var resolved = resolveFsPath(path);
    var stat = statSyncInternal(resolved, false);
    if (!stat) {
      if (opts.force) return;
      throw nodeError(2, "rm", path);
    }
    if (stat.isDirectory()) {
      if (!opts.recursive) {
        var rmdirResult = nodeHostJson(9025, 0,
          b64OfString(resolved), "");
        throwIfError(rmdirResult, "rmdir", path);
        return;
      }
      fsReaddirSync(resolved).forEach(function (name) {
        fsRmSync(pathModule.join(resolved, name), opts);
      });
      var result = nodeHostJson(9025, 0, b64OfString(resolved), "");
      throwIfError(result, "rmdir", path);
    } else {
      var unlinkResult = nodeHostJson(9026, 0,
        b64OfString(resolved), "");
      throwIfError(unlinkResult, "unlink", path);
    }
  }
  function simpleFsOp(op, syscall, path, dest) {
    var result = nodeHostJson(op, 0, b64OfString(resolveFsPath(path)),
      dest !== undefined ? b64OfString(resolveFsPath(dest)) : "");
    throwIfError(result, syscall, path, dest);
    return result;
  }
  // Callback + promise wrappers: IO runs synchronously in the
  // host, completion is queued as a macrotask (Node ordering
  // shape; the blocking itself is a documented partial).
  function asyncify(syncFn) {
    return function () {
      var args = [].slice.call(arguments);
      var callback = args.pop();
      if (typeof callback !== "function")
        throw invalidArgType("callback", "function", callback);
      var result, error = null;
      try { result = syncFn.apply(null, args); }
      catch (e) { error = e; }
      queueTask(function () {
        if (error) callback(error);
        else if (Array.isArray(result) && result._multi)
          callback.apply(null, [null].concat(result));
        else callback(null, result);
      });
    };
  }
  function promisifyFs(syncFn) {
    return function () {
      var args = [].slice.call(arguments);
      return new Promise(function (resolve, reject) {
        var result, error = null;
        try { result = syncFn.apply(null, args); }
        catch (e) { error = e; }
        queueTask(function () {
          if (error) reject(error);
          else resolve(result);
        });
      });
    };
  }
  function readFileImpl(path, options) {
    var encoding = null;
    if (typeof options === "string") encoding = options;
    else if (options && options.encoding) encoding = options.encoding;
    if (typeof path === "number") {
      // Numeric path is a file descriptor in Node.
      var chunks = [];
      while (true) {
        var chunk = Buffer.alloc(65536);
        var bytesRead = fsReadSync(path, chunk, 0, chunk.length,
                                   null);
        if (bytesRead === 0) break;
        chunks.push(chunk.subarray(0, bytesRead));
      }
      var fdBuf = Buffer.concat(chunks);
      return encoding ? fdBuf.toString(encoding) : fdBuf;
    }
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9021, 0, b64OfString(resolved), "");
    if (result && result.error === 21)
      throw nodeError(21, "read");
    throwIfError(result, "open", path);
    var buf = makeBuffer(b64ToBytes(result.data));
    return encoding ? buf.toString(encoding) : buf;
  }
  function createReadStream(path, options) {
    options = options || {};
    var stream = new Readable();
    stream.path = fsPathArg(path);
    var fd = null;
    var position = options.start || 0;
    var end = options.end === undefined ? Infinity : options.end;
    var closed = false;
    if (options.encoding) stream.setEncoding(options.encoding);
    stream._read = function (size) {
      if (closed) return;
      try {
        if (fd === null) {
          fd = fsOpenSync(path, options.flags || "r", options.mode);
          stream.fd = fd;
          stream.emit("open", fd);
          stream.emit("ready");
        }
        var want = Math.min(size || 65536, end - position + 1);
        if (want <= 0) {
          closeFd();
          stream.push(null);
          return;
        }
        var buffer = Buffer.alloc(want);
        var bytesRead = fsReadSync(fd, buffer, 0, want, position);
        if (bytesRead === 0) {
          closeFd();
          stream.push(null);
        } else {
          position += bytesRead;
          stream.bytesRead = (stream.bytesRead || 0) + bytesRead;
          stream.push(buffer.subarray(0, bytesRead));
        }
      } catch (e) {
        closeFd();
        stream.destroy(e);
      }
    };
    function closeFd() {
      if (fd !== null && !closed) {
        closed = true;
        try { fsCloseSync(fd); } catch (e) {}
        fd = null;
      }
    }
    stream._destroy = function (err, callback) {
      closeFd();
      callback(err);
    };
    stream.close = function (callback) {
      closeFd();
      stream.destroy();
      if (callback) queueTask(callback);
    };
    return stream;
  }
  function createWriteStream(path, options) {
    options = options || {};
    var fd = null;
    var stream = new Writable({
      write: function (chunk, encoding, callback) {
        try {
          if (fd === null) {
            fd = fsOpenSync(path, options.flags || "w", options.mode);
            stream.fd = fd;
            stream.emit("open", fd);
            stream.emit("ready");
          }
          var written = fsWriteSync(fd, chunk);
          stream.bytesWritten = (stream.bytesWritten || 0) + written;
          callback();
        } catch (e) { callback(e); }
      },
      final: function (callback) {
        if (fd !== null) {
          try { fsCloseSync(fd); } catch (e) { callback(e); return; }
          fd = null;
        }
        callback();
      }
    });
    stream.path = fsPathArg(path);
    stream.bytesWritten = 0;
    stream.close = function (callback) {
      stream.end(callback);
    };
    return stream;
  }
  var fsConstants = {
    F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1,
    O_RDONLY: 0, O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64,
    O_EXCL: 128, O_TRUNC: 512, O_APPEND: 1024, O_NONBLOCK: 2048,
    O_DIRECTORY: 65536, O_NOFOLLOW: 131072,
    S_IFMT: 61440, S_IFREG: 32768, S_IFDIR: 16384,
    S_IFCHR: 8192, S_IFBLK: 24576, S_IFIFO: 4096,
    S_IFLNK: 40960, S_IFSOCK: 49152,
    S_IRWXU: 448, S_IRUSR: 256, S_IWUSR: 128, S_IXUSR: 64,
    S_IRWXG: 56, S_IRGRP: 32, S_IWGRP: 16, S_IXGRP: 8,
    S_IRWXO: 7, S_IROTH: 4, S_IWOTH: 2, S_IXOTH: 1,
    COPYFILE_EXCL: 1, COPYFILE_FICLONE: 2, COPYFILE_FICLONE_FORCE: 4
  };
  var fsSyncImpls = {
    readFileSync: readFileImpl,
    writeFileSync: function (path, data, options) {
      fsWriteFileSync(path, data, options, false);
    },
    appendFileSync: function (path, data, options) {
      fsWriteFileSync(path, data, options, true);
    },
    statSync: function (path, options) {
      var stat = null;
      try { stat = fsStatSync(path, true, "stat", options); }
      catch (e) {
        if (options && options.throwIfNoEntry === false &&
            e.code === "ENOENT") return undefined;
        throw e;
      }
      return stat;
    },
    lstatSync: function (path, options) {
      try { return fsStatSync(path, false, "lstat", options); }
      catch (e) {
        if (options && options.throwIfNoEntry === false &&
            e.code === "ENOENT") return undefined;
        throw e;
      }
    },
    fstatSync: function (fd, options) {
      var result = nodeHostJson(9042, fd, "", "");
      throwIfError(result, "fstat");
      return new Stats(result, !!(options && options.bigint));
    },
    readdirSync: fsReaddirSync,
    mkdirSync: fsMkdirSync,
    rmdirSync: function (path, options) {
      if (options && options.recursive)
        return fsRmSync(path, { recursive: true, force: true });
      simpleFsOp(9025, "rmdir", path);
    },
    rmSync: fsRmSync,
    unlinkSync: function (path) { simpleFsOp(9026, "unlink", path); },
    renameSync: function (oldPath, newPath) {
      simpleFsOp(9027, "rename", oldPath, newPath);
    },
    copyFileSync: function (src, dest, mode) {
      var result = nodeHostJson(9028, mode === 1 ? 1 : 0,
        b64OfString(resolveFsPath(src)),
        b64OfString(resolveFsPath(dest)));
      throwIfError(result, "copyfile", src, dest);
    },
    cpSync: function (src, dest, options) {
      var stat = fsStatSync(src, true, "stat");
      if (stat.isDirectory()) {
        if (!options || !options.recursive)
          throw nodeError(21, "cp", src);
        fsMkdirSync(dest, { recursive: true });
        fsReaddirSync(src).forEach(function (name) {
          fsSyncImpls.cpSync(pathModule.join(src, name),
            pathModule.join(dest, name), options);
        });
      } else {
        fsSyncImpls.copyFileSync(src, dest);
      }
    },
    existsSync: function (path) {
      try {
        return statSyncInternal(resolveFsPath(path), true) !== null;
      } catch (e) { return false; }
    },
    accessSync: function (path, mode) {
      var r = host(9031, mode || 0,
        b64OfString(resolveFsPath(path)), "");
      if (r < 0) throw nodeError(-r, "access", path);
    },
    realpathSync: function (path) {
      var result = simpleFsOp(9032, "realpath", path);
      return stringOfB64(result.path);
    },
    readlinkSync: function (path) {
      var result = simpleFsOp(9035, "readlink", path);
      return stringOfB64(result.path);
    },
    symlinkSync: function (target, path) {
      var result = nodeHostJson(9033, 0, b64OfString(String(target)),
        b64OfString(resolveFsPath(path)));
      throwIfError(result, "symlink", target, path);
    },
    linkSync: function (existing, path) {
      simpleFsOp(9034, "link", existing, path);
    },
    truncateSync: function (path, len) {
      var result = nodeHostJson(9029, len || 0,
        b64OfString(resolveFsPath(path)), "");
      throwIfError(result, "truncate", path);
    },
    ftruncateSync: function (fd, len) {
      var result = nodeHostJson(9044, fd, "", String(len || 0));
      throwIfError(result, "ftruncate");
    },
    chmodSync: function (path, mode) {
      var result = nodeHostJson(9030, mode,
        b64OfString(resolveFsPath(path)), "");
      throwIfError(result, "chmod", path);
    },
    fchmodSync: function (fd, mode) {
      var result = nodeHostJson(9045, fd, "", String(mode));
      throwIfError(result, "fchmod");
    },
    chownSync: function () { throw notImplemented("fs.chownSync"); },
    fchownSync: function () { throw notImplemented("fs.fchownSync"); },
    lchmodSync: function () { throw notImplemented("fs.lchmodSync"); },
    utimesSync: function (path, atime, mtime) {
      var toMs = function (v) {
        return v instanceof Date ? v.getTime()
          : typeof v === "number" ? v * 1000 : Date.parse(v);
      };
      var result = nodeHostJson(9036, 0,
        b64OfString(resolveFsPath(path)),
        JSON.stringify([toMs(atime), toMs(mtime)]));
      throwIfError(result, "utimes", path);
    },
    futimesSync: function () { throw notImplemented("fs.futimesSync"); },
    mkdtempSync: function (prefix, options) {
      var result = nodeHostJson(9037, 0,
        b64OfString(resolveFsPath(prefix)), "");
      throwIfError(result, "mkdtemp", prefix);
      var made = stringOfB64(result.path);
      return options && options.encoding === "buffer"
        ? Buffer.from(made) : made;
    },
    openSync: fsOpenSync,
    closeSync: fsCloseSync,
    readSync: fsReadSync,
    writeSync: fsWriteSync,
    writevSync: function (fd, buffers, position) {
      var total = 0;
      buffers.forEach(function (buffer) {
        total += fsWriteSync(fd, buffer, 0, buffer.length,
          position === undefined || position === null
            ? null : position + total);
      });
      return total;
    },
    readvSync: function (fd, buffers, position) {
      var total = 0;
      buffers.forEach(function (buffer) {
        total += fsReadSync(fd, buffer, 0, buffer.length,
          position === undefined || position === null
            ? null : position + total);
      });
      return total;
    },
    fsyncSync: function (fd) {
      var result = nodeHostJson(9043, fd * 2, "", "");
      throwIfError(result, "fsync");
    },
    fdatasyncSync: function (fd) {
      var result = nodeHostJson(9043, fd * 2 + 1, "", "");
      throwIfError(result, "fdatasync");
    },
    opendirSync: function (path) {
      var entries = fsReaddirSync(path, { withFileTypes: true });
      var index = 0;
      return {
        path: resolveFsPath(path),
        readSync: function () {
          return index < entries.length ? entries[index++] : null;
        },
        closeSync: function () {},
        close: function (cb) { if (cb) queueTask(cb); },
        [Symbol.asyncIterator]: async function* () {
          while (index < entries.length) yield entries[index++];
        }
      };
    },
    globSync: function () { throw notImplemented("fs.globSync"); },
    watch: function () { throw notImplemented("fs.watch"); },
    watchFile: function () { throw notImplemented("fs.watchFile"); },
    unwatchFile: function () {}
  };
  fsSyncImpls.realpathSync.native = fsSyncImpls.realpathSync;
  var fsModule = Object.assign({}, fsSyncImpls, {
    constants: fsConstants,
    Stats: Stats, Dirent: Dirent,
    createReadStream: createReadStream,
    createWriteStream: createWriteStream,
    ReadStream: function (path, options) {
      return createReadStream(path, options);
    },
    WriteStream: function (path, options) {
      return createWriteStream(path, options);
    },
    exists: function (path, callback) {
      var exists = fsSyncImpls.existsSync(path);
      queueTask(function () { callback(exists); });
    }
  });
  // callback forms
  [["readFile", "readFileSync"], ["writeFile", "writeFileSync"],
   ["appendFile", "appendFileSync"], ["stat", "statSync"],
   ["lstat", "lstatSync"], ["fstat", "fstatSync"],
   ["readdir", "readdirSync"], ["mkdir", "mkdirSync"],
   ["rmdir", "rmdirSync"], ["rm", "rmSync"],
   ["unlink", "unlinkSync"], ["rename", "renameSync"],
   ["copyFile", "copyFileSync"], ["cp", "cpSync"],
   ["access", "accessSync"], ["realpath", "realpathSync"],
   ["readlink", "readlinkSync"], ["symlink", "symlinkSync"],
   ["link", "linkSync"], ["truncate", "truncateSync"],
   ["ftruncate", "ftruncateSync"], ["chmod", "chmodSync"],
   ["fchmod", "fchmodSync"], ["utimes", "utimesSync"],
   ["mkdtemp", "mkdtempSync"], ["open", "openSync"],
   ["close", "closeSync"], ["fsync", "fsyncSync"],
   ["fdatasync", "fdatasyncSync"], ["opendir", "opendirSync"]
  ].forEach(function (pair) {
    fsModule[pair[0]] = asyncify(fsSyncImpls[pair[1]]);
  });
  fsModule.read = function (fd, buffer, offset, length, position, callback) {
    if (typeof offset === "function") {
      callback = offset; offset = undefined;
    } else if (typeof length === "function") {
      callback = length; length = undefined;
    } else if (typeof position === "function") {
      callback = position; position = undefined;
    }
    var bytesRead = 0, error = null;
    try {
      bytesRead = fsReadSync(fd, buffer, offset, length, position);
    } catch (e) { error = e; }
    queueTask(function () {
      if (error) callback(error);
      else callback(null, bytesRead, buffer);
    });
  };
  fsModule.write = function (fd, buffer, offset, length, position, callback) {
    if (typeof offset === "function") {
      callback = offset; offset = undefined;
    } else if (typeof length === "function") {
      callback = length; length = undefined;
    } else if (typeof position === "function") {
      callback = position; position = undefined;
    }
    var written = 0, error = null;
    try {
      written = fsWriteSync(fd, buffer, offset, length, position);
    } catch (e) { error = e; }
    queueTask(function () {
      if (error) callback(error);
      else callback(null, written, buffer);
    });
  };
  // promises form (+ FileHandle basics)
  function FileHandle(fd, path) {
    EventEmitter.call(this);
    this.fd = fd;
    this._path = path;
  }
  var fileHandleProto = Object.create(eventEmitterProto);
  iface("FileHandle", FileHandle, fileHandleProto);
  Object.setPrototypeOf(FileHandle, EventEmitter);
  defMethod(fileHandleProto, "readFile", function (options) {
    var self = this;
    return promisifyFs(function () {
      var stat = fsSyncImpls.fstatSync(self.fd);
      var buffer = Buffer.alloc(stat.size);
      var offset = 0;
      while (offset < stat.size) {
        var n = fsReadSync(self.fd, buffer, offset,
          stat.size - offset, offset);
        if (n === 0) break;
        offset += n;
      }
      var encoding = typeof options === "string" ? options
        : options && options.encoding;
      return encoding ? buffer.toString(encoding) : buffer;
    })();
  });
  defMethod(fileHandleProto, "writeFile", function (data, options) {
    var self = this;
    return promisifyFs(function () {
      var bytes = dataToBytes(data,
        parseWriteOptions(options).encoding);
      fsWriteSync(self.fd, makeBuffer(bytes));
    })();
  });
  defMethod(fileHandleProto, "stat", function () {
    var self = this;
    return promisifyFs(function () {
      return fsSyncImpls.fstatSync(self.fd);
    })();
  });
  defMethod(fileHandleProto, "close", function () {
    var self = this;
    return promisifyFs(function () { fsCloseSync(self.fd); })();
  });
  defMethod(fileHandleProto, "read", function (buffer, offset, length, position) {
    var self = this;
    if (buffer && typeof buffer === "object" && !isTypedArray(buffer)) {
      var opts = buffer;
      buffer = opts.buffer || Buffer.alloc(16384);
      offset = opts.offset || 0;
      length = opts.length;
      position = opts.position;
    }
    if (!buffer) buffer = Buffer.alloc(16384);
    return promisifyFs(function () {
      var bytesRead = fsReadSync(self.fd, buffer, offset, length, position);
      return { bytesRead: bytesRead, buffer: buffer };
    })();
  });
  defMethod(fileHandleProto, "write", function (buffer, offset, length, position) {
    var self = this;
    return promisifyFs(function () {
      var bytesWritten = fsWriteSync(self.fd, buffer, offset, length, position);
      return { bytesWritten: bytesWritten, buffer: buffer };
    })();
  });
  defMethod(fileHandleProto, "truncate", function (len) {
    var self = this;
    return promisifyFs(function () {
      fsSyncImpls.ftruncateSync(self.fd, len);
    })();
  });
  defMethod(fileHandleProto, "sync", function () {
    var self = this;
    return promisifyFs(function () { fsSyncImpls.fsyncSync(self.fd); })();
  });
  defMethod(fileHandleProto, "datasync", function () {
    var self = this;
    return promisifyFs(function () {
      fsSyncImpls.fdatasyncSync(self.fd);
    })();
  });
  defMethod(fileHandleProto, "createReadStream", function (options) {
    return createReadStream(this._path, options);
  });
  defMethod(fileHandleProto, "createWriteStream", function (options) {
    return createWriteStream(this._path, options);
  });
  var fsPromises = {
    constants: fsConstants,
    readFile: promisifyFs(readFileImpl),
    writeFile: promisifyFs(function (path, data, options) {
      if (path instanceof FileHandle) return path.writeFile(data, options);
      fsWriteFileSync(path, data, options, false);
    }),
    appendFile: promisifyFs(function (path, data, options) {
      fsWriteFileSync(path, data, options, true);
    }),
    stat: promisifyFs(fsSyncImpls.statSync),
    lstat: promisifyFs(fsSyncImpls.lstatSync),
    readdir: promisifyFs(fsSyncImpls.readdirSync),
    mkdir: promisifyFs(fsSyncImpls.mkdirSync),
    rmdir: promisifyFs(fsSyncImpls.rmdirSync),
    rm: promisifyFs(fsSyncImpls.rmSync),
    unlink: promisifyFs(fsSyncImpls.unlinkSync),
    rename: promisifyFs(fsSyncImpls.renameSync),
    copyFile: promisifyFs(fsSyncImpls.copyFileSync),
    cp: promisifyFs(fsSyncImpls.cpSync),
    access: promisifyFs(fsSyncImpls.accessSync),
    realpath: promisifyFs(fsSyncImpls.realpathSync),
    readlink: promisifyFs(fsSyncImpls.readlinkSync),
    symlink: promisifyFs(fsSyncImpls.symlinkSync),
    link: promisifyFs(fsSyncImpls.linkSync),
    truncate: promisifyFs(fsSyncImpls.truncateSync),
    chmod: promisifyFs(fsSyncImpls.chmodSync),
    utimes: promisifyFs(fsSyncImpls.utimesSync),
    mkdtemp: promisifyFs(fsSyncImpls.mkdtempSync),
    opendir: promisifyFs(fsSyncImpls.opendirSync),
    open: function (path, flags, mode) {
      return promisifyFs(function () {
        var fd = fsOpenSync(path, flags || "r", mode);
        return new FileHandle(fd, resolveFsPath(path));
      })();
    },
    watch: function () { throw notImplemented("fs.promises.watch"); },
    glob: function () { throw notImplemented("fs.promises.glob"); }
  };
  fsModule.promises = fsPromises;

  // ---- url extras ----
  function fileURLToPath(url) {
    var parsed = url instanceof URL ? url : new URL(String(url));
    if (parsed.protocol !== "file:") {
      var err = new TypeError("The URL must be of scheme file");
      err.code = "ERR_INVALID_URL_SCHEME";
      throw err;
    }
    var path = decodeURIComponent(parsed.pathname);
    if (parsed.hostname && parsed.hostname !== "localhost")
      path = "//" + parsed.hostname + path;
    return path;
  }
  function pathToFileURL(path) {
    var resolved = pathModule.resolve(String(path));
    var encoded = resolved.split("/").map(function (segment) {
      return encodeURIComponent(segment);
    }).join("/");
    return new URL("file://" + encoded);
  }
  var urlModule = {
    URL: URL, URLSearchParams: URLSearchParams,
    fileURLToPath: fileURLToPath, pathToFileURL: pathToFileURL,
    format: function (url) {
      if (typeof url === "string") return url;
      if (url instanceof URL) return url.href;
      if (!url || typeof url !== "object") return String(url);
      var protocol = url.protocol ? String(url.protocol) : "";
      if (protocol && !protocol.endsWith(":")) protocol += ":";
      var host = url.host ? String(url.host) : "";
      if (!host && url.hostname) {
        host = String(url.hostname);
        if (url.port) host += ":" + url.port;
      }
      var auth = url.auth ? String(url.auth) + "@" : "";
      var slashes = !!host && !!protocol &&
        protocol !== "mailto:";
      var out = protocol;
      if (slashes && host) out += "//" + auth + host;
      else if (host) out += auth + host;
      var pathname = url.pathname ? String(url.pathname) : "";
      if (pathname) {
        if (host && !pathname.startsWith("/")) pathname = "/" + pathname;
        out += pathname;
      }
      var search = url.search ? String(url.search) : "";
      if (!search && url.query) {
        if (typeof url.query === "string") {
          // legacy: a string query is only used via search;
          // Node drops it here (parse puts it in search too)
          search = "";
        } else {
          var qs = querystringModule.stringify(url.query);
          if (qs) search = "?" + qs;
        }
      }
      if (search) out += search.startsWith("?") ? search : "?" + search;
      var hash = url.hash ? String(url.hash) : "";
      if (hash) out += hash.startsWith("#") ? hash : "#" + hash;
      return out;
    },
    parse: function (urlString) {
      var parsed = new URL(String(urlString));
      return {
        protocol: parsed.protocol, slashes: true,
        auth: parsed.username
          ? parsed.username + (parsed.password ? ":" + parsed.password : "")
          : null,
        host: parsed.host, port: parsed.port || null,
        hostname: parsed.hostname, hash: parsed.hash || null,
        search: parsed.search || null,
        query: parsed.search ? parsed.search.slice(1) : null,
        pathname: parsed.pathname,
        path: parsed.pathname + parsed.search,
        href: parsed.href
      };
    },
    resolve: function (from, to) { return new URL(to, from).href; },
    domainToASCII: function (domain) {
      var ascii = domainToASCII(String(domain));
      return ascii === null ? "" : ascii;
    },
    domainToUnicode: function (domain) {
      return domainToUnicodeInternal(String(domain));
    },
    Url: URL
  };

  // ---- timers module ----
  var timersModule = {
    setTimeout: setTimeoutFn, clearTimeout: clearTimer,
    setInterval: setIntervalFn, clearInterval: clearTimer,
    setImmediate: setImmediateFn, clearImmediate: clearImmediateFn
  };
  var timersPromises = {
    setTimeout: function (delay, value, options) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeoutFn(function () { resolve(value); }, delay);
        if (options && options.signal) {
          if (options.signal.aborted) {
            clearTimer(timer);
            reject(options.signal.reason);
          } else {
            options.signal.addEventListener("abort", function () {
              clearTimer(timer);
              reject(options.signal.reason);
            }, { once: true });
          }
        }
        if (options && options.ref === false) timer.unref();
      });
    },
    setImmediate: function (value, options) {
      return new Promise(function (resolve, reject) {
        var immediate = setImmediateFn(function () { resolve(value); });
        if (options && options.signal) {
          if (options.signal.aborted) {
            clearImmediateFn(immediate);
            reject(options.signal.reason);
          } else {
            options.signal.addEventListener("abort", function () {
              clearImmediateFn(immediate);
              reject(options.signal.reason);
            }, { once: true });
          }
        }
      });
    },
    setInterval: async function* (delay, value, options) {
      while (true) {
        await timersPromises.setTimeout(delay, undefined, options);
        yield value;
      }
    }
  };

  // ---- assert ----
  // Node-shaped failure messages: +/- diffs with sorted keys
  // for deep/strict comparisons, same-structure and
  // reference-equal headers, match/throws wording. Honest
  // limits: ok() cannot show the caller's source expression
  // (stack frames carry no locations), so it shows the value;
  // no caret pointers under function/symbol diffs.
  function AssertionError(options) {
    options = options || {};
    var err = new Error(options.message || "Assertion failed");
    err.name = "AssertionError";
    err.code = "ERR_ASSERTION";
    err.actual = options.actual;
    err.expected = options.expected;
    err.operator = options.operator;
    err.generatedMessage = !!options.generatedMessage;
    Object.setPrototypeOf(err, assertionErrorProto);
    return err;
  }
  var assertionErrorProto = Object.create(Error.prototype);
  iface("AssertionError", AssertionError, assertionErrorProto);
  function assertThrow(actual, expected, message, operator,
                       generated) {
    if (message instanceof Error) throw message;
    throw new AssertionError({
      message: message, actual: actual, expected: expected,
      operator: operator, generatedMessage: generated
    });
  }
  // Leaf rendering inside diffs: Errors collapse to
  // [Error: msg], everything else is plain inspect.
  function assertLeaf(v) {
    if (v instanceof Error) {
      var name = typeof v.name === "string" && v.name
        ? v.name : "Error";
      return "[" + name + (v.message ? ": " + v.message : "") + "]";
    }
    if (v instanceof WeakMap) return "WeakMap { <items unknown> }";
    if (v instanceof WeakSet) return "WeakSet { <items unknown> }";
    return inspect(v, 2);
  }
  function assertContainerKind(v) {
    if (v === null || typeof v !== "object") return null;
    if (Array.isArray(v)) return "array";
    if (Buffer.isBuffer(v)) return "buffer";
    if (isTypedArray(v)) return "typed";
    if (v instanceof Map) return "map";
    if (v instanceof Set) return "set";
    if (v instanceof Date || v instanceof RegExp ||
        v instanceof Error || v instanceof WeakMap ||
        v instanceof WeakSet || isArrayBuffer(v) ||
        dataViewBrand.has(v)) return null;
    return "object";
  }
  function assertHeader(v, kind) {
    if (kind === "array") return "[";
    if (kind === "buffer")
      return "Buffer(" + v.length + ") [Uint8Array] [";
    if (kind === "typed")
      return (v[Symbol.toStringTag] || "TypedArray") +
        "(" + v.length + ") [";
    if (kind === "map") return "Map(" + v.size + ") {";
    if (kind === "set") return "Set(" + v.size + ") {";
    var ctor = inspCtorName(v);
    if (Object.getPrototypeOf(v) === null)
      return "[Object: null prototype] {";
    return (ctor ? ctor + " " : "") + "{";
  }
  function assertClose(kind) {
    return kind === "array" || kind === "buffer" ||
      kind === "typed" ? "]" : "}";
  }
  // Entries as [keyLabel|null, value, getterLabel|null].
  function assertEntries(v, kind) {
    var out = [];
    if (kind === "array" || kind === "buffer" ||
        kind === "typed") {
      for (var i = 0; i < v.length; i++)
        out.push([null, v[i], null]);
      if (kind === "array")
        Object.keys(v).forEach(function (k) {
          if (!/^(0|[1-9][0-9]*)$/.test(k) ||
              Number(k) >= v.length)
            out.push([k, v[k], null]);
        });
      return out;
    }
    if (kind === "map") {
      v.forEach(function (value, key) {
        out.push([assertLeaf(key) + " =>", value, null]);
      });
      return out;
    }
    if (kind === "set") {
      v.forEach(function (value) { out.push([null, value, null]); });
      return out;
    }
    var keys = Object.keys(v).sort();
    Object.getOwnPropertySymbols(v).forEach(function (sym) {
      var d = Object.getOwnPropertyDescriptor(v, sym);
      if (d && d.enumerable) keys.push(sym);
    });
    keys.forEach(function (k) {
      var d = Object.getOwnPropertyDescriptor(v, k);
      var label = typeof k === "symbol" ? String(k)
        : /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k
        : inspQuoteStr(k);
      var getter = null;
      if (d && !("value" in d))
        getter = d.get && d.set ? "[Getter/Setter: "
          : d.get ? "[Getter: " : "[Setter: ";
      out.push([label + ":", v[k], getter]);
    });
    return out;
  }
  // Diff lines: [sign, text] with sign " ", "+" or "-".
  // Equal subtrees expand fully (Node diff shape); circular
  // ancestors get <ref *N> / [Circular *N] like inspect.
  function assertDiffLines(a, b, depth, ancA, ancB, refs) {
    if (ancA.indexOf(a) >= 0 && ancB.indexOf(b) >= 0) {
      if (!refs.has(a)) refs.set(a, refs.size + 1);
      return [[" ", "  ".repeat(depth) +
               "[Circular *" + refs.get(a) + "]"]];
    }
    if (sameValue(a, b) || deepStrictEqual(a, b))
      return assertEqualLines(a, depth, ancA, refs);
    var kindA = assertContainerKind(a);
    var kindB = assertContainerKind(b);
    var sameKind = kindA && kindA === kindB &&
      (kindA !== "object" ||
       Object.getPrototypeOf(a) === Object.getPrototypeOf(b)) &&
      (kindA !== "typed" ||
       a[Symbol.toStringTag] === b[Symbol.toStringTag]);
    if (!sameKind) {
      var lines = [];
      assertEqualLines(a, depth, ancA, refs).forEach(function (l) {
        lines.push(["+", l[1]]);
      });
      assertEqualLines(b, depth, ancB, refs).forEach(function (l) {
        lines.push(["-", l[1]]);
      });
      return lines;
    }
    var pad = "  ".repeat(depth);
    var inner = "  ".repeat(depth + 1);
    var out = [[" ", pad + assertHeader(a, kindA)]];
    var entriesA = assertEntries(a, kindA);
    var entriesB = assertEntries(b, kindB);
    // Merge by label (arrays/typed/set merge by position).
    var merged = [];
    var usedB = [];
    entriesA.forEach(function (ea, i) {
      var match = -1;
      for (var j = 0; j < entriesB.length; j++) {
        if (usedB[j]) continue;
        if (ea[0] === null ? j === i : entriesB[j][0] === ea[0]) {
          match = j; break;
        }
      }
      if (match >= 0) usedB[match] = true;
      merged.push([ea, match >= 0 ? entriesB[match] : null]);
    });
    entriesB.forEach(function (eb, j) {
      if (!usedB[j]) merged.push([null, eb]);
    });
    if (kindA === "object")
      merged.sort(function (x, y) {
        var kx = (x[0] || x[1])[0], ky = (y[0] || y[1])[0];
        return kx < ky ? -1 : kx > ky ? 1 : 0;
      });
    ancA.push(a); ancB.push(b);
    merged.forEach(function (pair, idx) {
      var ea = pair[0], eb = pair[1];
      var label = (ea || eb)[0];
      var prefix = inner + (label ? label + " " : "");
      var sub;
      if (ea && eb && !ea[2] && !eb[2]) {
        sub = assertDiffLines(ea[1], eb[1], depth + 1,
                              ancA, ancB, refs);
        // Re-anchor: first line carries the label, the rest
        // keep their own indentation.
        var leafPair = sub.length >= 2 && sub[0][0] === "+" &&
          sub[1][0] === "-";
        sub = sub.map(function (l, li) {
          if (li === 0 || (leafPair && li === 1))
            return [l[0], prefix +
              l[1].slice("  ".repeat(depth + 1).length)];
          return l;
        });
      } else {
        sub = [];
        if (ea)
          assertValueLines(ea, depth + 1, ancA, refs)
            .forEach(function (l) {
              sub.push(["+", prefix + l]);
            });
        if (eb)
          assertValueLines(eb, depth + 1, ancB, refs)
            .forEach(function (l) {
              sub.push(["-", prefix + l]);
            });
      }
      if (idx < merged.length - 1)
        sub = sub.map(function (l) { return [l[0], l[1] + ","]; });
      // Commas belong on the last line of each sign run, not
      // every line: undo for all but run ends.
      if (idx < merged.length - 1) {
        for (var s = 0; s < sub.length - 1; s++)
          if (sub[s][0] === sub[s + 1][0] || sub[s][0] === " ")
            sub[s] = [sub[s][0], sub[s][1].slice(0, -1)];
      }
      out = out.concat(sub);
    });
    ancA.pop(); ancB.pop();
    out.push([" ", pad + assertClose(kindA)]);
    return out;
  }
  function assertValueLines(entry, depth, anc, refs) {
    var lines = assertEqualLines(entry[1], depth, anc, refs)
      .map(function (l) {
        return l[1].slice("  ".repeat(depth).length);
      });
    if (entry[2]) {
      lines[0] = entry[2] + lines[0];
      lines[lines.length - 1] += "]";
    }
    return lines;
  }
  function assertEqualLines(v, depth, anc, refs) {
    var pad = "  ".repeat(depth);
    if (v instanceof WeakMap || v instanceof WeakSet) {
      var wname = v instanceof WeakMap ? "WeakMap" : "WeakSet";
      return [[" ", pad + wname + " {"],
              [" ", pad + "  <items unknown>"],
              [" ", pad + "}"]];
    }
    var kind = assertContainerKind(v);
    if (!kind)
      return [[" ", pad + assertLeaf(v)]];
    if (anc.indexOf(v) >= 0) {
      if (!refs.has(v)) refs.set(v, refs.size + 1);
      return [[" ", pad + "[Circular *" + refs.get(v) + "]"]];
    }
    var entries = assertEntries(v, kind);
    if (!entries.length)
      return [[" ", pad + assertHeader(v, kind) +
               assertClose(kind)]];
    var out = [[" ", pad + assertHeader(v, kind)]];
    anc.push(v);
    entries.forEach(function (entry, idx) {
      var label = entry[0];
      var prefix = "  ".repeat(depth + 1) +
        (label ? label + " " : "");
      var sub = assertValueLines(entry, depth + 1, anc, refs)
        .map(function (l, li) {
          return [" ", li === 0 ? prefix + l
            : "  ".repeat(depth + 1) + l];
        });
      if (idx < entries.length - 1)
        sub[sub.length - 1] =
          [" ", sub[sub.length - 1][1] + ","];
      out = out.concat(sub);
    });
    anc.pop();
    out.push([" ", pad + assertClose(kind)]);
    return out;
  }
  function assertRenderLines(lines) {
    return lines.map(function (l) {
      // Sign replaces the first indent space.
      return l[0] === " " ? l[1]
        : l[0] + l[1].slice(1);
    }).join("\n");
  }
  // The +/- body shared by strict/deep failures, or the
  // short "a !== b" form for small primitives.
  function assertDiffBody(a, b) {
    var leafA = assertLeaf(a), leafB = assertLeaf(b);
    var lenA = typeof a === "string" ? a.length : leafA.length;
    var lenB = typeof b === "string" ? b.length : leafB.length;
    var bothPrim = assertContainerKind(a) === null &&
      assertContainerKind(b) === null &&
      typeof a !== "object" && typeof b !== "object" &&
      typeof a !== "function" && typeof b !== "function";
    var oneNullish = (a === null || a === undefined) !==
      (b === null || b === undefined);
    if ((bothPrim || oneNullish) && lenA + lenB <= 12 &&
        !sameValue(a, -0) && !sameValue(b, -0) &&
        !(a !== null && typeof a === "object" &&
          assertEntries(a, assertContainerKind(a) || "object")
            .length) &&
        !(b !== null && typeof b === "object" &&
          assertEntries(b, assertContainerKind(b) || "object")
            .length))
      return { text: leafA + " !== " + leafB, diff: false };
    var refs = new Map();
    var lines = assertDiffLines(a, b, 1, [], [], refs);
    var text = assertRenderLines(lines);
    if (refs.size) {
      // Node marks the first occurrence; our renderer only
      // knows refs after the fact, so patch the header line
      // of each referenced container at depth 0/1.
      refs.forEach(function (num) {
        text = text.replace(/^(\s*)(\{|Map|Set|\[)/m,
          "$1<ref *" + num + "> $2");
      });
    }
    // Caret under the first differing character for
    // single-line primitive diffs with a shared prefix.
    if (bothPrim && leafA.indexOf("\n") < 0 &&
        leafB.indexOf("\n") < 0) {
      var i = 0;
      while (i < leafA.length && i < leafB.length &&
             leafA[i] === leafB[i]) i++;
      if (i >= 3 && i < Math.max(leafA.length, leafB.length))
        text += "\n" + " ".repeat(i + 2) + "^";
    }
    return { text: text, diff: true };
  }
  function assertSameStructure(actual, expected, message,
                               operator) {
    var refs = new Map();
    var body = assertRenderLines(
      assertEqualLines(actual, 0, [], refs));
    assertThrow(actual, expected,
      message !== undefined ? message
        : "Values have same structure but are not " +
          "reference-equal:\n\n" + body + "\n",
      operator, message === undefined);
  }
  function assertCompareFail(actual, expected, message,
                             operator, header) {
    if (message instanceof Error) throw message;
    var body = assertDiffBody(actual, expected);
    var text;
    if (message !== undefined)
      text = operator === "strictEqual" ||
             operator === "deepStrictEqual"
        ? message + (body.diff ? "\n+ actual - expected" : "") +
          "\n\n" + body.text + "\n" : message;
    else
      text = header + (body.diff ? "\n+ actual - expected" : "") +
        "\n\n" + body.text + "\n";
    assertThrow(actual, expected, text, operator,
                message === undefined);
  }
  function assertDeepEqualLoose(a, b, seen) {
    if (a == b) return true; // eslint-disable-line eqeqeq
    if (typeof a !== "object" || typeof b !== "object" ||
        a === null || b === null) return false;
    if (a instanceof Date || b instanceof Date)
      return a instanceof Date && b instanceof Date &&
        a.getTime() == b.getTime(); // eslint-disable-line
    if (a instanceof RegExp || b instanceof RegExp)
      return a instanceof RegExp && b instanceof RegExp &&
        a.source === b.source && a.flags === b.flags;
    var keysA = Object.keys(a), keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(function (key) {
      return Object.prototype.hasOwnProperty.call(b, key) &&
        assertDeepEqualLoose(a[key], b[key]);
    });
  }
  function assertReferenceOnly(v) {
    return v instanceof WeakMap || v instanceof WeakSet ||
      (!!v && typeof v === "object" &&
       Object.prototype.toString.call(v) === "[object Promise]");
  }
  function assertValidateThrown(thrown, error, message, operator,
                                missing) {
    // Returns true when the thrown value satisfies `error`;
    // otherwise throws the AssertionError Node would raise.
    if (error === undefined || error === null) return true;
    if (error instanceof RegExp) {
      if (error.test(String(thrown))) return true;
      assertThrow(thrown, error,
        message !== undefined ? message
          : "The input did not match the regular expression " +
            String(error) + ". Input:\n\n" +
            inspect(String(thrown), 2) + "\n",
        operator, message === undefined);
    }
    if (typeof error === "function") {
      // A constructor (has a prototype object) vs a plain
      // validation function.
      if (error.prototype &&
          (error === Error ||
           error.prototype instanceof Error ||
           /^[A-Z]/.test(error.name || ""))) {
        if (thrown instanceof error) return true;
        var received = thrown && thrown.constructor
          ? thrown.constructor.name : typeof thrown;
        assertThrow(thrown, error,
          message !== undefined ? message
            : "The error is expected to be an instance of \"" +
              error.name + "\". Received \"" + received +
              "\"\n\nError message:\n\n" +
              (thrown && thrown.message !== undefined
                ? thrown.message : String(thrown)),
          operator, message === undefined);
      }
      if (error.call({}, thrown) === true) return true;
      assertThrow(thrown, error,
        message !== undefined ? message
          : "The validation function is expected to return " +
            "\"true\". Received false\n\nCaught error:\n\n" +
            String(thrown),
        operator, message === undefined);
    }
    if (typeof error === "object") {
      var keys = Object.keys(error);
      var ok = keys.every(function (key) {
        return deepStrictEqual(thrown && thrown[key], error[key]);
      });
      if (ok) return true;
      var actualPart = {};
      keys.forEach(function (key) {
        actualPart[key] = thrown && thrown[key];
      });
      var refs = new Map();
      var lines = assertDiffLines(actualPart, error, 1, [], [],
                                  refs);
      lines[0] = [" ", "  Comparison {"];
      assertThrow(thrown, error,
        message !== undefined ? message
          : "Expected values to be strictly deep-equal:\n" +
            "+ actual - expected\n\n" +
            assertRenderLines(lines) + "\n",
        operator, message === undefined);
    }
    return true;
  }
  function makeAssert(strictMode) {
    function assertModule(value, message) {
      if (arguments.length === 0)
        assertThrow(undefined, true,
          "No value argument passed to `assert.ok()`",
          "==", true);
      if (!value) {
        if (message !== undefined)
          assertThrow(value, true, message, "==", false);
        assertThrow(value, true,
          "The expression evaluated to a falsy value:\n\n" +
          "  assert.ok(" + inspect(value, 1) + ")\n",
          "==", true);
      }
    }
    assertModule.ok = assertModule;
    assertModule.AssertionError = AssertionError;
    assertModule.fail = function (message) {
      if (arguments.length > 1) {
        // Deprecated Node form: fail(actual, expected,
        // message, operator).
        assertThrow(arguments[0], arguments[1],
          typeof arguments[2] === "string" ? arguments[2]
            : "Failed",
          arguments[3] || "fail",
          typeof arguments[2] !== "string");
      }
      assertThrow(undefined, undefined,
        typeof message === "string" ? message : "Failed",
        "fail", typeof message !== "string");
    };
    assertModule.equal = function (actual, expected, message) {
      if (strictMode)
        return assertModule.strictEqual(actual, expected,
                                        message);
      if (actual != expected) // eslint-disable-line eqeqeq
        assertThrow(actual, expected,
          message !== undefined ? message
            : assertLeaf(actual) + " == " + assertLeaf(expected),
          "==", message === undefined);
    };
    assertModule.notEqual = function (actual, expected, message) {
      if (strictMode)
        return assertModule.notStrictEqual(actual, expected,
                                           message);
      if (actual == expected) // eslint-disable-line eqeqeq
        assertThrow(actual, expected,
          message !== undefined ? message
            : assertLeaf(actual) + " != " + assertLeaf(expected),
          "!=", message === undefined);
    };
    assertModule.strictEqual = function (actual, expected,
                                         message) {
      if (sameValue(actual, expected)) return;
      if (actual !== null && expected !== null &&
          (typeof actual === "object" ||
           typeof actual === "function") &&
          (typeof expected === "object" ||
           typeof expected === "function")) {
        if (deepStrictEqual(actual, expected) &&
            !assertReferenceOnly(actual))
          assertSameStructure(actual, expected, message,
                              "strictEqual");
        assertCompareFail(actual, expected, message,
          "strictEqual",
          "Expected \"actual\" to be reference-equal to " +
          "\"expected\":");
      }
      assertCompareFail(actual, expected, message, "strictEqual",
        "Expected values to be strictly equal:");
    };
    assertModule.notStrictEqual = function (actual, expected,
                                            message) {
      if (sameValue(actual, expected))
        assertThrow(actual, expected,
          message !== undefined ? message
            : "Expected \"actual\" to be strictly unequal to: " +
              assertLeaf(actual),
          "notStrictEqual", message === undefined);
    };
    function deepFail(actual, expected, message, operator) {
      if (assertReferenceOnly(actual) &&
          assertReferenceOnly(expected) &&
          actual.constructor === expected.constructor)
        assertSameStructure(actual, expected, message, operator);
      assertCompareFail(actual, expected, message, operator,
        "Expected values to be strictly deep-equal:");
    }
    assertModule.deepEqual = function (actual, expected, message) {
      if (strictMode)
        return assertModule.deepStrictEqual(actual, expected,
                                            message);
      if (!assertDeepEqualLoose(actual, expected))
        deepFail(actual, expected, message, "deepEqual");
    };
    assertModule.deepStrictEqual = function (actual, expected,
                                             message) {
      if (!deepStrictEqual(actual, expected) ||
          (assertReferenceOnly(actual) && actual !== expected))
        deepFail(actual, expected, message, "deepStrictEqual");
    };
    assertModule.notDeepEqual = function (actual, expected,
                                          message) {
      var equal = strictMode
        ? deepStrictEqual(actual, expected)
        : assertDeepEqualLoose(actual, expected);
      if (equal && !(assertReferenceOnly(actual) &&
                     actual !== expected)) {
        var op = strictMode ? "notDeepStrictEqual"
                            : "notDeepEqual";
        if (actual !== null && typeof actual === "object") {
          var refs = new Map();
          assertThrow(actual, expected,
            message !== undefined ? message
              : "Expected \"actual\" not to be strictly " +
                "deep-equal to:\n\n" +
                assertRenderLines(assertEqualLines(
                  actual, 0, [], refs)) + "\n",
            op, message === undefined);
        }
        assertThrow(actual, expected,
          message !== undefined ? message
            : "Expected \"actual\" not to be strictly " +
              "deep-equal to: " + assertLeaf(actual),
          op, message === undefined);
      }
    };
    assertModule.notDeepStrictEqual = function (actual, expected,
                                                message) {
      var wasStrict = strictMode;
      strictMode = true;
      try {
        assertModule.notDeepEqual(actual, expected, message);
      } finally { strictMode = wasStrict; }
    };
    function throwsImpl(fn, error, message, operator, missing) {
      var thrown = null, didThrow = false;
      try { fn(); } catch (e) { thrown = e; didThrow = true; }
      if (!didThrow) {
        var name = typeof error === "function" && error.name
          ? " (" + error.name + ")" : "";
        assertThrow(undefined, error,
          missing + name +
            (message !== undefined ? ": " + message : "."),
          operator, false);
      }
      assertValidateThrown(thrown, error, message, operator);
      return true;
    }
    assertModule.throws = function (fn, error, message) {
      if (typeof error === "string") {
        message = error; error = undefined;
      }
      return throwsImpl(fn, error, message, "throws",
                        "Missing expected exception");
    };
    assertModule.doesNotThrow = function (fn, error, message) {
      if (typeof error === "string") {
        message = error; error = undefined;
      }
      try { fn(); }
      catch (e) {
        if (error !== undefined && error !== null) {
          var matches = typeof error === "function"
            ? e instanceof error
            : error instanceof RegExp
              ? error.test(String(e)) : false;
          if (!matches) throw e;
        }
        assertThrow(e, undefined,
          message !== undefined ? message
            : "Got unwanted exception.\nActual message: \"" +
              (e && e.message !== undefined ? e.message
                                            : String(e)) + "\"",
          "doesNotThrow", false);
      }
    };
    assertModule.rejects = async function (fn, error, message) {
      if (typeof error === "string") {
        message = error; error = undefined;
      }
      var promise = typeof fn === "function" ? fn() : fn;
      var thrown = null, didThrow = false;
      try { await promise; }
      catch (e) { thrown = e; didThrow = true; }
      if (!didThrow) {
        var name = typeof error === "function" && error.name
          ? " (" + error.name + ")" : "";
        assertThrow(undefined, error,
          "Missing expected rejection" + name +
            (message !== undefined ? ": " + message : "."),
          "rejects", false);
      }
      assertValidateThrown(thrown, error, message, "rejects");
      return true;
    };
    assertModule.doesNotReject = async function (fn, message) {
      var promise = typeof fn === "function" ? fn() : fn;
      try { await promise; }
      catch (e) {
        assertThrow(e, undefined,
          message !== undefined ? message
            : "Got unwanted rejection.\nActual message: \"" +
              (e && e.message !== undefined ? e.message
                                            : String(e)) + "\"",
          "doesNotReject", false);
      }
    };
    assertModule.ifError = function (value) {
      if (value !== null && value !== undefined)
        assertThrow(value, null,
          "ifError got unwanted exception: " +
            (value instanceof Error ? value.message
             : assertLeaf(value)),
          "ifError", false);
    };
    function matchImpl(string, regexp, message, operator,
                       shouldMatch) {
      if (typeof string !== "string")
        assertThrow(string, regexp,
          "The \"string\" argument must be of type string. " +
          "Received " + nodeReceived(string),
          operator, true);
      if (!(regexp instanceof RegExp))
        assertThrow(string, regexp,
          "The \"regexp\" argument must be an instance of " +
          "RegExp. Received " + nodeReceived(regexp),
          operator, true);
      if (regexp.test(string) !== shouldMatch)
        assertThrow(string, regexp,
          message !== undefined ? message
            : (shouldMatch
                ? "The input did not match the regular " +
                  "expression "
                : "The input was expected to not match the " +
                  "regular expression ") +
              String(regexp) + ". Input:\n\n" +
              inspect(string, 2) + "\n",
          operator, message === undefined);
    }
    assertModule.match = function (string, regexp, message) {
      matchImpl(string, regexp, message, "match", true);
    };
    assertModule.doesNotMatch = function (string, regexp,
                                          message) {
      matchImpl(string, regexp, message, "doesNotMatch", false);
    };
    return assertModule;
  }
  var assertModule = makeAssert(false);
  var assertStrictModule = makeAssert(true);
  assertModule.strict = assertStrictModule;
  assertStrictModule.strict = assertStrictModule;

  // ---- querystring / string_decoder ----
  var querystringModule = {
    parse: function (str, sep, eq) {
      var out = Object.create(null);
      if (!str) return out;
      String(str).split(sep || "&").forEach(function (pair) {
        if (!pair) return;
        var idx = pair.indexOf(eq || "=");
        var key = idx >= 0 ? pair.slice(0, idx) : pair;
        var value = idx >= 0 ? pair.slice(idx + (eq || "=").length) : "";
        key = querystringModule.unescape(key.replace(/\+/g, " "));
        value = querystringModule.unescape(
          value.replace(/\+/g, " "));
        if (out[key] === undefined) out[key] = value;
        else if (Array.isArray(out[key])) out[key].push(value);
        else out[key] = [out[key], value];
      });
      return out;
    },
    stringify: function (obj, sep, eq) {
      sep = sep || "&";
      eq = eq || "=";
      var parts = [];
      Object.keys(obj || {}).forEach(function (key) {
        var value = obj[key];
        var encodedKey = querystringModule.escape(key);
        if (Array.isArray(value)) {
          value.forEach(function (item) {
            parts.push(encodedKey + eq +
              querystringModule.escape(String(item)));
          });
        } else if (value === null || value === undefined) {
          parts.push(encodedKey + eq);
        } else {
          parts.push(encodedKey + eq +
            querystringModule.escape(String(value)));
        }
      });
      return parts.join(sep);
    },
    escape: function (str) { return encodeURIComponent(String(str)); },
    unescape: function (str) {
      // Lenient percent-decoding: valid %XX decode as UTF-8
      // bytes, invalid sequences stay literal, + is literal
      // here (parse converts it to space first).
      str = String(str);
      var bytes = [];
      for (var i = 0; i < str.length; i++) {
        if (str[i] === "%" && i + 2 < str.length &&
            /^[0-9a-fA-F]{2}$/.test(str.slice(i + 1, i + 3))) {
          bytes.push(parseInt(str.slice(i + 1, i + 3), 16));
          i += 2;
        } else {
          var encoded = utf8Encode(str[i]);
          for (var j = 0; j < encoded.length; j++)
            bytes.push(encoded[j]);
        }
      }
      return utf8Decode(bytes, false, false, true).text;
    }
  };
  function StringDecoder(encoding) {
    this.encoding = normalizeEncoding(encoding);
    this._pending = [];
  }
  var stringDecoderProto = {};
  iface("StringDecoder", StringDecoder, stringDecoderProto);
  defMethod(stringDecoderProto, "write", function (buffer) {
    var bytes = this._pending.concat(bufferBytes(buffer));
    if (this.encoding === "utf8") {
      var result = utf8Decode(bytes, false, true, true);
      this._pending = bytes.slice(result.consumed);
      return result.text;
    }
    this._pending = [];
    return bytesToString(bytes, this.encoding);
  });
  defMethod(stringDecoderProto, "end", function (buffer) {
    var text = buffer ? this.write(buffer) : "";
    if (this._pending.length) {
      text += bytesToString(this._pending, this.encoding);
      this._pending = [];
    }
    return text;
  });
  var stringDecoderModule = { StringDecoder: StringDecoder };

  // ---- zlib (host compress/decompress ops) ----
  var ZLIB_FORMATS = { gzip: 0, deflate: 1, deflateRaw: 2 };
  function zlibSync(format, decompress, data) {
    var bytes = dataToBytes(data, "utf8");
    var result = host(decompress ? 9007 : 9006, ZLIB_FORMATS[format],
      bytesToB64(bytes), "", true);
    if (result === null || result === undefined) {
      var err = new Error("zlib " + (decompress ? "decompression" : "compression") + " failed");
      err.code = "Z_DATA_ERROR";
      throw err;
    }
    return makeBuffer(b64ToBytes(result));
  }
  var zlibModule = { constants: {
    Z_NO_FLUSH: 0, Z_FINISH: 4, Z_DEFAULT_COMPRESSION: -1,
    Z_BEST_SPEED: 1, Z_BEST_COMPRESSION: 9
  } };
  [["gzip", "gzip"], ["deflate", "deflate"],
   ["deflateRaw", "deflateRaw"]].forEach(function (pair) {
    zlibModule[pair[0] + "Sync"] = function (data) {
      return zlibSync(pair[1], false, data);
    };
    zlibModule[pair[0]] = function (data, options, callback) {
      if (typeof options === "function") {
        callback = options; options = undefined;
      }
      var result, error = null;
      try { result = zlibSync(pair[1], false, data); }
      catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    };
  });
  [["gunzip", "gzip"], ["inflate", "deflate"],
   ["inflateRaw", "deflateRaw"], ["unzip", null]].forEach(function (pair) {
    zlibModule[pair[0] + "Sync"] = function (data) {
      if (pair[1]) return zlibSync(pair[1], true, data);
      var bytes = dataToBytes(data, "utf8");
      var format = bytes.length >= 2 && bytes[0] === 0x1f &&
        bytes[1] === 0x8b ? "gzip" : "deflate";
      return zlibSync(format, true, data);
    };
    zlibModule[pair[0]] = function (data, options, callback) {
      if (typeof options === "function") {
        callback = options; options = undefined;
      }
      var result, error = null;
      try { result = zlibModule[pair[0] + "Sync"](data); }
      catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    };
  });
  [["createGzip", "gzip", false], ["createGunzip", "gzip", true],
   ["createDeflate", "deflate", false],
   ["createInflate", "deflate", true],
   ["createDeflateRaw", "deflateRaw", false],
   ["createInflateRaw", "deflateRaw", true],
   ["createUnzip", null, true]].forEach(function (spec) {
    zlibModule[spec[0]] = function () {
      var chunks = [];
      return new Transform({
        transform: function (chunk, encoding, callback) {
          chunks.push(bufferBytes(chunk));
          callback();
        },
        flush: function (callback) {
          var all = [];
          chunks.forEach(function (c) { all = all.concat(c); });
          try {
            var out = spec[1]
              ? zlibSync(spec[1], spec[2], makeBuffer(all))
              : zlibModule.unzipSync(makeBuffer(all));
            callback(null, out);
          } catch (e) { callback(e); }
        }
      });
    };
  });
  var crc32Table = null;
  zlibModule.crc32 = function (data, value) {
    var bytes;
    if (typeof data === "string")
      bytes = dataToBytes(data, "utf8");
    else if (isTypedArray(data) || dataViewBrand.has(data) ||
             isArrayBuffer(data))
      bytes = bufferBytes(data);
    else {
      var err = new TypeError('The "data" argument must be of ' +
        "type string or an instance of Buffer, TypedArray, or " +
        "DataView. Received type " + typeof data +
        " (" + String(data) + ")");
      err.code = "ERR_INVALID_ARG_TYPE";
      throw err;
    }
    if (!crc32Table) {
      crc32Table = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++)
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crc32Table.push(c >>> 0);
      }
    }
    var crc = (value === undefined ? 0 : value >>> 0) ^ 0xffffffff;
    for (var i = 0; i < bytes.length; i++)
      crc = crc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };
  zlibModule.brotliCompressSync = function () {
    throw notImplemented("zlib.brotliCompressSync");
  };
  zlibModule.brotliDecompressSync = function () {
    throw notImplemented("zlib.brotliDecompressSync");
  };
  zlibModule.zstdCompressSync = function () {
    throw notImplemented("zlib.zstdCompressSync");
  };
  zlibModule.zstdDecompressSync = function () {
    throw notImplemented("zlib.zstdDecompressSync");
  };

  // ---- node crypto (random family + hashes/HMAC/KDFs) ----
  // Hash cores reuse the prelude SHA-1/256/512 family (same
  // closure); MD5 + SHA-224 + SHA-512/224/256 IVs live here.
  // Hash/Hmac are Transform streams like Node: write/end
  // feed update, the digest is pushed on flush. Ciphers,
  // sign/verify, key generation and scrypt stay honest stubs.
  var SHA224_H = [0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939,
                  0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4];
  var SHA512_224_H = [
    0x8c3d37c819544da2n, 0x73e1996689dcd4d6n,
    0x1dfab7ae32ff9c82n, 0x679dd514582f9fcfn,
    0x0f6d2b697bd44da8n, 0x77e36f7304c48942n,
    0x3f9d85a86a1d36c8n, 0x1112e6ad91d692a1n];
  var SHA512_256_H = [
    0x22312194fc2bf72cn, 0x9f555fa3c84c64c2n,
    0x2393b86b6f53b151n, 0x963877195940eabdn,
    0x96283ee2a88effe3n, 0xbe5e1e2553863992n,
    0x2b0199fc2c85b8aan, 0x0eb72ddc81c52ca2n];
  function md5(bytes) {
    var S = [7,12,17,22, 7,12,17,22, 7,12,17,22, 7,12,17,22,
             5,9,14,20, 5,9,14,20, 5,9,14,20, 5,9,14,20,
             4,11,16,23, 4,11,16,23, 4,11,16,23, 4,11,16,23,
             6,10,15,21, 6,10,15,21, 6,10,15,21, 6,10,15,21];
    var K = [];
    for (var ki = 0; ki < 64; ki++)
      K.push(Math.floor(Math.abs(Math.sin(ki + 1)) * 4294967296));
    var data = bytes.slice();
    var bitLen = bytes.length * 8;
    data.push(0x80);
    while (data.length % 64 !== 56) data.push(0);
    for (var li = 0; li < 8; li++)
      data.push(Math.floor(bitLen / Math.pow(2, li * 8)) & 255);
    var a0 = 0x67452301, b0 = 0xefcdab89,
        c0 = 0x98badcfe, d0 = 0x10325476;
    for (var block = 0; block < data.length; block += 64) {
      var m = [];
      for (var wi = 0; wi < 16; wi++) {
        var o = block + wi * 4;
        m.push(data[o] | (data[o + 1] << 8) |
               (data[o + 2] << 16) | (data[o + 3] << 24));
      }
      var a = a0, b = b0, c = c0, d = d0;
      for (var i = 0; i < 64; i++) {
        var f, g;
        if (i < 16) { f = (b & c) | (~b & d); g = i; }
        else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
        else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
        else { f = c ^ (b | ~d); g = (7 * i) % 16; }
        var tmp = d; d = c; c = b;
        var sum = (a + f + K[i] + m[g]) | 0;
        b = (b + ((sum << S[i]) | (sum >>> (32 - S[i])))) | 0;
        a = tmp;
      }
      a0 = (a0 + a) | 0; b0 = (b0 + b) | 0;
      c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
    }
    var out = [];
    [a0, b0, c0, d0].forEach(function (w) {
      for (var i = 0; i < 4; i++) out.push((w >>> (i * 8)) & 255);
    });
    return out;
  }
  // name -> {block, digest(bytes)}; aliases Node accepts
  var HASH_ALGS = {
    "md5": { block: 64, fn: md5 },
    "sha1": { block: 64, fn: sha1 },
    "sha224": { block: 64, fn: function (b) {
      return sha256(b, SHA224_H, 7); } },
    "sha256": { block: 64, fn: sha256 },
    "sha384": { block: 128, fn: function (b) {
      return sha512Family(b, SHA384_H, 6); } },
    "sha512": { block: 128, fn: function (b) {
      return sha512Family(b, SHA512_H, 8); } },
    "sha512-224": { block: 128, fn: function (b) {
      return sha512Family(b, SHA512_224_H, 4).slice(0, 28); } },
    "sha512-256": { block: 128, fn: function (b) {
      return sha512Family(b, SHA512_256_H, 4); } }
  };
  function hashAlgName(algorithm, forDigest) {
    if (typeof algorithm !== "string") {
      var err = new TypeError("The \"algorithm\" argument must be " +
        "of type string. Received type " + typeof algorithm +
        " (" + algorithm + ")");
      err.code = "ERR_INVALID_ARG_TYPE";
      throw err;
    }
    var name = algorithm.toLowerCase().replace(/-/g, "");
    if (name === "sha512224") name = "sha512-224";
    else if (name === "sha512256") name = "sha512-256";
    if (!HASH_ALGS[name]) {
      if (forDigest) {
        var derr = new TypeError("Invalid digest: " + algorithm);
        derr.code = "ERR_CRYPTO_INVALID_DIGEST";
        throw derr;
      }
      throw new Error("Digest method not supported");
    }
    return name;
  }
  function cryptoDataBytes(data, encoding, argName) {
    if (typeof data === "string")
      return stringToBytes(data, normalizeEncoding(encoding));
    if (data && (ArrayBuffer.isView(data) ||
                 data instanceof ArrayBuffer))
      return bufferBytes(data);
    var err = new TypeError("The \"" + (argName || "data") +
      "\" argument must be of type string or an instance of " +
      "Buffer, TypedArray, or DataView. Received type " +
      (data === null ? "null" : typeof data) +
      (typeof data === "number" ? " (" + data + ")" : ""));
    err.code = "ERR_INVALID_ARG_TYPE";
    throw err;
  }
  function hashFinalizedError() {
    var err = new Error("Digest already called");
    err.code = "ERR_CRYPTO_HASH_FINALIZED";
    return err;
  }
  // shared Hash/Hmac object: Transform + update/digest/copy
  function makeHashObject(algName, keyBytes) {
    var alg = HASH_ALGS[algName];
    var chunks = [];
    var finalized = false;
    function compute() {
      var all = [];
      chunks.forEach(function (c) { all = all.concat(c); });
      if (!keyBytes) return alg.fn(all);
      var key = keyBytes;
      if (key.length > alg.block) key = alg.fn(key);
      var ipad = [], opad = [];
      for (var i = 0; i < alg.block; i++) {
        var kb = i < key.length ? key[i] : 0;
        ipad.push(kb ^ 0x36); opad.push(kb ^ 0x5c);
      }
      return alg.fn(opad.concat(alg.fn(ipad.concat(all))));
    }
    var obj = new Transform({
      transform: function (chunk, encoding, callback) {
        try { obj.update(chunk, encoding); callback(); }
        catch (e) { callback(e); }
      },
      flush: function (callback) {
        if (finalized) { callback(hashFinalizedError()); return; }
        finalized = true;
        callback(null, makeBuffer(compute()));
      }
    });
    obj.update = function (data, encoding) {
      if (finalized) throw hashFinalizedError();
      chunks.push(cryptoDataBytes(data, encoding));
      return obj;
    };
    obj.digest = function (encoding) {
      if (finalized) throw hashFinalizedError();
      finalized = true;
      var out = compute();
      if (encoding === undefined) return makeBuffer(out);
      var enc = BUFFER_ENCODINGS[String(encoding).toLowerCase()];
      if (!enc) return makeBuffer(out);
      return bytesToString(out, enc);
    };
    if (!keyBytes) {
      // Hash.copy exists in Node; Hmac has no copy
      obj.copy = function () {
        if (finalized) throw hashFinalizedError();
        var dup = makeHashObject(algName, null);
        chunks.forEach(function (c) { dup.update(makeBuffer(c)); });
        return dup;
      };
    }
    return obj;
  }
  function hmacBytes(algName, keyBytes, dataBytes) {
    var h = makeHashObject(algName, keyBytes);
    h.update(makeBuffer(dataBytes));
    return bufferBytes(h.digest());
  }
  function pbkdf2Bytes(password, salt, iterations, keylen, algName) {
    var pw = cryptoDataBytes(password, undefined, "password");
    var saltBytes = cryptoDataBytes(salt, undefined, "salt");
    if (typeof iterations !== "number" || iterations < 1 ||
        iterations > 2147483647) {
      var err = new RangeError("The value of \"iterations\" is out " +
        "of range. It must be >= 1 && <= 2147483647. Received " +
        iterations);
      err.code = "ERR_OUT_OF_RANGE";
      throw err;
    }
    if (typeof keylen !== "number" || keylen < 0 ||
        keylen > 2147483647) {
      var kerr = new RangeError("The value of \"keylen\" is out " +
        "of range. It must be >= 0 && <= 2147483647. Received " +
        keylen);
      kerr.code = "ERR_OUT_OF_RANGE";
      throw kerr;
    }
    if (keylen === 0) throw new Error("Deriving bits failed");
    var out = [];
    var blockIndex = 1;
    while (out.length < keylen) {
      var block = saltBytes.concat([
        (blockIndex >>> 24) & 255, (blockIndex >>> 16) & 255,
        (blockIndex >>> 8) & 255, blockIndex & 255]);
      var u = hmacBytes(algName, pw, block);
      var t = u.slice();
      for (var i = 1; i < iterations; i++) {
        u = hmacBytes(algName, pw, u);
        for (var j = 0; j < t.length; j++) t[j] ^= u[j];
      }
      out = out.concat(t);
      blockIndex++;
    }
    return out.slice(0, keylen);
  }
  function hkdfBytes(algName, ikm, salt, info, keylen) {
    var ikmBytes = cryptoDataBytes(ikm, undefined, "ikm");
    var saltBytes = cryptoDataBytes(salt, undefined, "salt");
    var infoBytes = cryptoDataBytes(info, undefined, "info");
    if (typeof keylen !== "number" || keylen < 0 ||
        keylen > 2147483647) {
      var err = new RangeError("The value of \"keylen\" is out " +
        "of range. It must be >= 0 && <= 2147483647. Received " +
        keylen);
      err.code = "ERR_OUT_OF_RANGE";
      throw err;
    }
    if (keylen === 0) throw new Error("Deriving bits failed");
    var hashLen = HASH_ALGS[algName].fn([]).length;
    if (saltBytes.length === 0)
      saltBytes = new Array(hashLen).fill(0);
    var prk = hmacBytes(algName, saltBytes, ikmBytes);
    var out = [], t = [], counter = 1;
    while (out.length < keylen) {
      t = hmacBytes(algName, prk, t.concat(infoBytes, [counter]));
      out = out.concat(t);
      counter++;
    }
    return out.slice(0, keylen);
  }
  function scryptBytes(password, salt, keylen, options) {
    options = options || {};
    var N = options.N || 16384, r = options.r || 8, p = options.p || 1;
    if (N <= 1 || (N & (N - 1)) !== 0) {
      var err = new RangeError("Invalid scrypt params");
      err.code = "ERR_CRYPTO_INVALID_SCRYPT_PARAMS";
      throw err;
    }
    var pw = cryptoDataBytes(password, undefined, "password");
    var saltBytes = cryptoDataBytes(salt, undefined, "salt");
    var hostResult = nodeHostJson(9096, 0, b64OfBytes(pw),
      JSON.stringify({ salt: b64OfBytes(saltBytes), keylen: keylen,
                       N: N, r: r, p: p }));
    if (hostResult && hostResult.data)
      return b64ToBytes(hostResult.data);
    var B = pbkdf2Bytes(makeBuffer(pw), makeBuffer(saltBytes), 1, p * 128 * r, "sha256");
    function salsa208(block) {
      var x = new Array(16), orig = new Array(16);
      for (var i = 0; i < 16; i++) {
        x[i] = (block[i * 4] | (block[i * 4 + 1] << 8) |
          (block[i * 4 + 2] << 16) | (block[i * 4 + 3] << 24)) >>> 0;
        orig[i] = x[i];
      }
      function rot(v, n) { return ((v << n) | (v >>> (32 - n))) >>> 0; }
      function qr(a, b, c, d) {
        x[b] ^= rot((x[a] + x[d]) >>> 0, 7);
        x[c] ^= rot((x[b] + x[a]) >>> 0, 9);
        x[d] ^= rot((x[c] + x[b]) >>> 0, 13);
        x[a] ^= rot((x[d] + x[c]) >>> 0, 18);
      }
      for (var round = 0; round < 8; round += 2) {
        qr(0, 4, 8, 12); qr(5, 9, 13, 1); qr(10, 14, 2, 6);
        qr(15, 3, 7, 11); qr(0, 1, 2, 3); qr(5, 6, 7, 4);
        qr(10, 11, 8, 9); qr(15, 12, 13, 14);
      }
      var out = new Array(64);
      for (var j = 0; j < 16; j++) {
        var v = (x[j] + orig[j]) >>> 0;
        out[j * 4] = v & 255; out[j * 4 + 1] = (v >>> 8) & 255;
        out[j * 4 + 2] = (v >>> 16) & 255; out[j * 4 + 3] = v >>> 24;
      }
      return out;
    }
    function blockMix(block) {
      var X = block.slice((2 * r - 1) * 64, 2 * r * 64);
      var Y = new Array(2 * r);
      for (var i = 0; i < 2 * r; i++) {
        var chunk = block.slice(i * 64, (i + 1) * 64);
        for (var j = 0; j < 64; j++) X[j] ^= chunk[j];
        X = salsa208(X);
        Y[i] = X.slice();
      }
      var out = new Array(128 * r);
      var pos = 0;
      for (var e = 0; e < 2 * r; e += 2)
        for (var q = 0; q < 64; q++) out[pos++] = Y[e][q];
      for (var o = 1; o < 2 * r; o += 2)
        for (var q2 = 0; q2 < 64; q2++) out[pos++] = Y[o][q2];
      return out;
    }
    function integerify(block) {
      var offset = (2 * r - 1) * 64;
      return (block[offset] | (block[offset + 1] << 8) |
        (block[offset + 2] << 16) | (block[offset + 3] << 24)) >>> 0;
    }
    for (var chunkIndex = 0; chunkIndex < p; chunkIndex++) {
      var block = B.slice(chunkIndex * 128 * r,
        (chunkIndex + 1) * 128 * r);
      var V = [];
      for (var i2 = 0; i2 < N; i2++) {
        V.push(block.slice());
        block = blockMix(block);
      }
      for (var j2 = 0; j2 < N; j2++) {
        var idx = integerify(block) % N;
        for (var k = 0; k < block.length; k++) block[k] ^= V[idx][k];
        block = blockMix(block);
      }
      for (var m = 0; m < block.length; m++)
        B[chunkIndex * 128 * r + m] = block[m];
    }
    return pbkdf2Bytes(makeBuffer(pw), makeBuffer(B), 1, keylen, "sha256");
  }
  function makeKeyObject(bytes) {
    var stored = bytes.slice();
    return {
      type: "secret",
      symmetricKeySize: stored.length,
      export: function () { return makeBuffer(stored.slice()); }
    };
  }
  function cipherSpec(algorithm) {
    var match = String(algorithm).toLowerCase()
      .match(/^aes-(128|192|256)-(gcm|cbc|ctr)$/);
    if (!match) {
      var err = new Error("Unknown cipher");
      err.code = "ERR_CRYPTO_UNKNOWN_CIPHER";
      throw err;
    }
    return { bits: Number(match[1]), mode: match[2].toUpperCase(),
             name: "AES-" + match[2].toUpperCase() };
  }
  function makeCipherObject(algorithm, key, iv, decrypt, options) {
    var spec = cipherSpec(algorithm);
    var keyBytes = key && key.type === "secret" && key.export
      ? bufferBytes(key.export())
      : cryptoDataBytes(key, undefined, "key");
    if (keyBytes.length * 8 !== spec.bits) {
      var kerr = new RangeError("Invalid key length");
      kerr.code = "ERR_CRYPTO_INVALID_KEYLEN";
      throw kerr;
    }
    var ivBytes = iv === null || iv === undefined ? []
      : cryptoDataBytes(iv, undefined, "iv");
    var chunks = [], finalized = false, aad = [], authTag = null;
    var autoPadding = !options || options.autoPadding !== false;
    function compute() {
      var all = [];
      chunks.forEach(function (c) { all = all.concat(c); });
      if (spec.mode === "GCM") {
        if (!decrypt) {
          var sealed = aesEncryptDecrypt("AES-GCM",
            { iv: makeBuffer(ivBytes),
              additionalData: makeBuffer(aad), tagLength: 128 },
            keyBytes, all, false);
          authTag = sealed.slice(sealed.length - 16);
          return sealed.slice(0, sealed.length - 16);
        }
        if (!authTag) {
          var terr = new Error("Unsupported state or unable to " +
            "authenticate data");
          terr.code = "ERR_CRYPTO_INVALID_AUTH_TAG";
          throw terr;
        }
        return aesEncryptDecrypt("AES-GCM",
          { iv: makeBuffer(ivBytes),
            additionalData: makeBuffer(aad), tagLength: 128 },
          keyBytes, all.concat(authTag), true);
      }
      if (spec.mode === "CTR")
        return aesEncryptDecrypt("AES-CTR",
          { counter: makeBuffer(ivBytes), length: 128 },
          keyBytes, all, false);
      // CBC: aesCbcCrypt pads/unpads; honour autoPadding=false by
      // pre-padding with a full block trick is overkill: when
      // disabled and input is block aligned, encrypt with padding
      // then drop the padding block (ECB-like chaining makes the
      // first blocks identical).
      var out = aesEncryptDecrypt("AES-CBC",
        { iv: makeBuffer(ivBytes) }, keyBytes, all, decrypt);
      if (!autoPadding && !decrypt && all.length % 16 === 0 &&
          all.length > 0)
        out = out.slice(0, all.length);
      return out;
    }
    var obj = new Transform({
      transform: function (chunk, encoding, callback) {
        try { obj.update(chunk, encoding); callback(); }
        catch (e) { callback(e); }
      },
      flush: function (callback) {
        if (finalized) { callback(new Error("Cipher final already called")); return; }
        finalized = true;
        try { callback(null, makeBuffer(compute())); }
        catch (e) { callback(e); }
      }
    });
    obj.update = function (data, inputEncoding, outputEncoding) {
      if (finalized) throw new Error("Cipher update after final");
      chunks.push(cryptoDataBytes(data, inputEncoding));
      var empty = makeBuffer([]);
      if (outputEncoding)
        return bytesToString([], BUFFER_ENCODINGS[
          String(outputEncoding).toLowerCase()] || "utf8");
      return empty;
    };
    obj.final = function (outputEncoding) {
      if (finalized) throw new Error("Cipher final already called");
      finalized = true;
      var out = compute();
      if (outputEncoding)
        return bytesToString(out, BUFFER_ENCODINGS[
          String(outputEncoding).toLowerCase()] || "utf8");
      return makeBuffer(out);
    };
    obj.setAAD = function (data) {
      aad = cryptoDataBytes(data, undefined, "aad");
      return obj;
    };
    obj.getAuthTag = function () {
      if (!authTag) throw new Error("Auth tag not available");
      return makeBuffer(authTag.slice());
    };
    obj.setAuthTag = function (tag) {
      authTag = cryptoDataBytes(tag, undefined, "authTag");
      return obj;
    };
    obj.setAutoPadding = function (value) {
      autoPadding = value !== false;
      return obj;
    };
    return obj;
  }
  var cryptoModule = {
    randomBytes: function (size, callback) {
      var bytes = b64ToBytes(hostRandomB64(size));
      var buf = makeBuffer(bytes);
      if (typeof callback === "function") {
        queueTask(function () { callback(null, buf); });
        return undefined;
      }
      return buf;
    },
    randomFillSync: function (buffer, offset, size) {
      offset = offset || 0;
      size = size === undefined ? buffer.length - offset : size;
      var bytes = b64ToBytes(hostRandomB64(size));
      for (var i = 0; i < size; i++) buffer[offset + i] = bytes[i];
      return buffer;
    },
    randomFill: function (buffer, offset, size, callback) {
      if (typeof offset === "function") {
        callback = offset; offset = 0; size = buffer.length;
      } else if (typeof size === "function") {
        callback = size; size = buffer.length - offset;
      }
      cryptoModule.randomFillSync(buffer, offset, size);
      queueTask(function () { callback(null, buffer); });
    },
    randomUUID: function () { return cryptoObj.randomUUID(); },
    randomInt: function (min, max, callback) {
      if (max === undefined || typeof max === "function") {
        callback = max;
        max = min;
        min = 0;
      }
      var range = max - min;
      var bytes = b64ToBytes(hostRandomB64(6));
      var value = 0;
      bytes.forEach(function (b) { value = value * 256 + b; });
      var result = min + Math.floor((value / Math.pow(2, 48)) * range);
      if (typeof callback === "function") {
        queueTask(function () { callback(null, result); });
        return undefined;
      }
      return result;
    },
    timingSafeEqual: function (a, b) {
      var ba = bufferBytes(a), bb = bufferBytes(b);
      if (ba.length !== bb.length) {
        var err = new RangeError("Input buffers must have the same byte length");
        err.code = "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH";
        throw err;
      }
      var diff = 0;
      for (var i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
      return diff === 0;
    },
    getRandomValues: function (array) {
      return cryptoObj.getRandomValues(array);
    },
    webcrypto: cryptoObj,
    subtle: cryptoObj.subtle,
    constants: {},
    getCiphers: function () {
      return ["aes-128-cbc", "aes-128-ctr", "aes-128-gcm",
        "aes-192-cbc", "aes-192-ctr", "aes-192-gcm",
        "aes-256-cbc", "aes-256-ctr", "aes-256-gcm"];
    },
    getHashes: function () {
      return Object.keys(HASH_ALGS).sort();
    },
    getCurves: function () { return []; },
    createHash: function (algorithm) {
      return makeHashObject(hashAlgName(algorithm, false), null);
    },
    createHmac: function (algorithm, key) {
      var name = hashAlgName(algorithm, true);
      return makeHashObject(name,
        cryptoDataBytes(key, undefined, "key"));
    },
    createCipheriv: function (algorithm, key, iv, options) {
      return makeCipherObject(algorithm, key, iv, false, options);
    },
    createDecipheriv: function (algorithm, key, iv, options) {
      return makeCipherObject(algorithm, key, iv, true, options);
    },
    generateKeySync: function (type, options) {
      options = options || {};
      var length = options.length;
      if (type === "hmac") {
        if (!length || length % 8 !== 0) {
          var err = new RangeError("Invalid key length");
          err.code = "ERR_OUT_OF_RANGE";
          throw err;
        }
        return makeKeyObject(b64ToBytes(hostRandomB64(length / 8)));
      }
      if (type === "aes") {
        if ([128, 192, 256].indexOf(length) < 0) {
          var aerr = new RangeError("Invalid key length");
          aerr.code = "ERR_OUT_OF_RANGE";
          throw aerr;
        }
        return makeKeyObject(b64ToBytes(hostRandomB64(length / 8)));
      }
      var terr = new TypeError("Invalid key type: " + type);
      terr.code = "ERR_INVALID_ARG_VALUE";
      throw terr;
    },
    generateKey: function (type, options, callback) {
      var result, error = null;
      try { result = cryptoModule.generateKeySync(type, options); }
      catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    },
    createSign: function () { throw notImplemented("crypto.createSign"); },
    createVerify: function () {
      throw notImplemented("crypto.createVerify");
    },
    generateKeyPair: function () {
      throw notImplemented("crypto.generateKeyPair");
    },
    pbkdf2: function (password, salt, iterations, keylen, digest,
                      callback) {
      var result, error = null;
      try {
        result = makeBuffer(pbkdf2Bytes(password, salt, iterations,
          keylen, hashAlgName(digest, true)));
      } catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    },
    pbkdf2Sync: function (password, salt, iterations, keylen, digest) {
      return makeBuffer(pbkdf2Bytes(password, salt, iterations,
        keylen, hashAlgName(digest, true)));
    },
    scrypt: function (password, salt, keylen, options, callback) {
      if (typeof options === "function") {
        callback = options; options = undefined;
      }
      var result, error = null;
      try {
        result = makeBuffer(scryptBytes(password, salt, keylen, options));
      } catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    },
    scryptSync: function (password, salt, keylen, options) {
      return makeBuffer(scryptBytes(password, salt, keylen, options));
    },
    hkdf: function (digest, ikm, salt, info, keylen, callback) {
      var result, error = null;
      try {
        result = makeBuffer(hkdfBytes(hashAlgName(digest, true),
          ikm, salt, info, keylen)).buffer;
      } catch (e) { error = e; }
      queueTask(function () { callback(error, result); });
    },
    hkdfSync: function (digest, ikm, salt, info, keylen) {
      return makeBuffer(hkdfBytes(hashAlgName(digest, true),
        ikm, salt, info, keylen)).buffer;
    }
  };

  // ---- dns (lookup via host getaddrinfo; rest stubs) ----
  function dnsLookup(hostname, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    options = options || {};
    var result = nodeHostJson(9050, options.family || 0,
      b64OfString(String(hostname)), "");
    queueTask(function () {
      if (result.error || !result.addresses || !result.addresses.length) {
        var err = new Error("getaddrinfo ENOTFOUND " + hostname);
        err.code = "ENOTFOUND";
        err.hostname = String(hostname);
        err.syscall = "getaddrinfo";
        callback(err);
        return;
      }
      if (options.all) {
        callback(null, result.addresses.map(function (entry) {
          return { address: entry[0], family: entry[1] };
        }));
      } else {
        callback(null, result.addresses[0][0], result.addresses[0][1]);
      }
    });
  }
  var dnsModule = {
    lookup: dnsLookup,
    lookupService: function () { throw notImplemented("dns.lookupService"); },
    resolve: function (hostname, rrtype, callback) {
      if (typeof rrtype === "function") {
        callback = rrtype;
        rrtype = "A";
      }
      if (rrtype === "A" || rrtype === "AAAA") {
        dnsLookup(hostname, { all: true, family: rrtype === "A" ? 4 : 6 },
          function (err, addresses) {
            if (err) callback(err);
            else callback(null, addresses.map(function (a) {
              return a.address;
            }));
          });
        return;
      }
      queueTask(function () {
        var err = new Error("query" + rrtype + " ENOTFOUND " + hostname);
        err.code = "ENOTFOUND";
        callback(err);
      });
    },
    getServers: function () { return []; },
    setServers: function () { throw notImplemented("dns.setServers"); }
  };
  ["resolve4", "resolve6"].forEach(function (name) {
    dnsModule[name] = function (hostname, options, callback) {
      if (typeof options === "function") {
        callback = options;
        options = {};
      }
      dnsModule.resolve(hostname, name === "resolve4" ? "A" : "AAAA",
        callback);
    };
  });
  ["resolveMx", "resolveTxt", "resolveSrv", "resolveNs", "resolveCname",
   "resolveSoa", "resolvePtr", "reverse"].forEach(function (name) {
    dnsModule[name] = function () {
      throw notImplemented("dns." + name);
    };
  });
  dnsModule.promises = {
    lookup: function (hostname, options) {
      return new Promise(function (resolve, reject) {
        dnsLookup(hostname, options || {}, function (err, address, family) {
          if (err) reject(err);
          else if (options && options.all) resolve(address);
          else resolve({ address: address, family: family });
        });
      });
    },
    resolve: function (hostname, rrtype) {
      return new Promise(function (resolve, reject) {
        dnsModule.resolve(hostname, rrtype || "A", function (err, records) {
          err ? reject(err) : resolve(records);
        });
      });
    },
    getServers: function () { return []; }
  };

  // ---- net / http / https ----
  function isIPv4(str) {
    var parts = String(str).split(".");
    return parts.length === 4 && parts.every(function (part) {
      return /^(0|[1-9]\d*)$/.test(part) && Number(part) <= 255;
    });
  }
  function isIPv6(str) {
    str = String(str);
    if (!/^[0-9a-fA-F:]+$/.test(str) || str.indexOf(":") < 0) return false;
    var halves = str.split("::");
    if (halves.length > 2) return false;
    function countGroups(s) {
      if (s === "") return 0;
      var groups = s.split(":");
      return groups.every(function (g) {
        return /^[0-9a-fA-F]{1,4}$/.test(g);
      }) ? groups.length : -1;
    }
    if (halves.length === 2) {
      var left = countGroups(halves[0]);
      var right = countGroups(halves[1]);
      return left >= 0 && right >= 0 && left + right < 8;
    }
    return countGroups(str) === 8;
  }
  var netModule = {
    isIP: function (str) { return isIPv4(str) ? 4 : isIPv6(str) ? 6 : 0; },
    isIPv4: isIPv4, isIPv6: isIPv6,
    createServer: function () { throw notImplemented("net.createServer"); },
    connect: function () { throw notImplemented("net.connect"); },
    createConnection: function () {
      throw notImplemented("net.createConnection");
    },
    Server: function () { throw notImplemented("net.Server"); },
    Socket: function () { throw notImplemented("net.Socket"); },
    BlockList: function () { throw notImplemented("net.BlockList"); },
    SocketAddress: function () {
      throw notImplemented("net.SocketAddress");
    }
  };
  var HTTP_STATUS_CODES = {
    100: "Continue", 101: "Switching Protocols", 200: "OK",
    201: "Created", 202: "Accepted", 204: "No Content",
    301: "Moved Permanently", 302: "Found", 303: "See Other",
    304: "Not Modified", 307: "Temporary Redirect",
    308: "Permanent Redirect", 400: "Bad Request",
    401: "Unauthorized", 403: "Forbidden", 404: "Not Found",
    405: "Method Not Allowed", 408: "Request Timeout",
    409: "Conflict", 410: "Gone", 413: "Payload Too Large",
    418: "I'm a Teapot", 429: "Too Many Requests",
    500: "Internal Server Error", 501: "Not Implemented",
    502: "Bad Gateway", 503: "Service Unavailable",
    504: "Gateway Timeout"
  };
  function httpRequest(isHttps, urlOrOptions, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    options = options || {};
    var urlString;
    var method = options.method || "GET";
    var headers = Object.assign({}, options.headers || {});
    if (typeof urlOrOptions === "string" || urlOrOptions instanceof URL) {
      urlString = String(urlOrOptions);
    } else {
      var opts = urlOrOptions || {};
      method = opts.method || method;
      headers = Object.assign(headers, opts.headers || {});
      var protocol = opts.protocol || (isHttps ? "https:" : "http:");
      var hostName = opts.hostname || opts.host || "localhost";
      var port = opts.port ? ":" + opts.port : "";
      var path = opts.path || "/";
      urlString = protocol + "//" + hostName + port + path;
      if (opts.auth) headers.Authorization = "Basic " +
        bytesToB64(utf8Encode(opts.auth));
    }
    var request = new EventEmitter();
    var bodyChunks = [];
    var ended = false;
    request.method = method;
    request.path = new URL(urlString).pathname;
    request.host = new URL(urlString).host;
    request.setHeader = function (name, value) { headers[name] = value; };
    request.getHeader = function (name) { return headers[name]; };
    request.removeHeader = function (name) { delete headers[name]; };
    request.setTimeout = function () { return request; };
    request.write = function (chunk, encoding, cb) {
      if (typeof encoding === "function") { cb = encoding; encoding = undefined; }
      bodyChunks.push(Buffer.isBuffer(chunk) ? chunk
        : Buffer.from(String(chunk), encoding));
      if (cb) queueMicrotask(cb);
      return true;
    };
    request.abort = function () {
      var err = new Error("socket hang up");
      err.code = "ECONNRESET";
      request.emit("error", err);
    };
    request.destroy = function (err) {
      if (err) request.emit("error", err);
      return request;
    };
    request.end = function (chunk, encoding, cb) {
      if (typeof chunk === "function") { cb = chunk; chunk = undefined; }
      if (chunk !== undefined && chunk !== null)
        request.write(chunk, encoding);
      if (ended) return request;
      ended = true;
      var body = bodyChunks.length
        ? Buffer.concat(bodyChunks) : undefined;
      fetch(urlString, {
        method: method, headers: headers,
        body: method === "GET" || method === "HEAD" ? undefined : body,
        redirect: "manual"
      }).then(function (response) {
        return response.arrayBuffer().then(function (arrayBuffer) {
          var res = new Readable();
          res.statusCode = response.status;
          res.statusMessage = response.statusText;
          res.httpVersion = "1.1";
          res.method = method;
          res.url = urlString;
          res.headers = {};
          res.rawHeaders = [];
          response.headers.forEach(function (value, name) {
            res.headers[name.toLowerCase()] = value;
            res.rawHeaders.push(name, value);
          });
          var bytes = new Uint8ArrayCtor(arrayBuffer);
          if (bytes.length) res.push(makeBuffer(
            Array.prototype.slice.call(bytes)));
          res.push(null);
          request.emit("response", res);
          if (callback) callback(res);
          if (cb) cb();
        });
      }, function (err) {
        request.emit("error", err);
      });
      return request;
    };
    if (callback) request.once("response", function () {});
    return request;
  }
  function makeHttpModule(isHttps) {
    return {
      METHODS: ["ACL", "BIND", "CHECKOUT", "CONNECT", "COPY",
        "DELETE", "GET", "HEAD", "LINK", "LOCK", "M-SEARCH",
        "MERGE", "MKACTIVITY", "MKCALENDAR", "MKCOL", "MOVE",
        "NOTIFY", "OPTIONS", "PATCH", "POST", "PROPFIND",
        "PROPPATCH", "PURGE", "PUT", "REBIND", "REPORT",
        "SEARCH", "SOURCE", "SUBSCRIBE", "TRACE", "UNBIND",
        "UNLINK", "UNLOCK", "UNSUBSCRIBE"],
      STATUS_CODES: HTTP_STATUS_CODES,
      globalAgent: { maxSockets: Infinity, sockets: {}, requests: {} },
      Agent: function () { throw notImplemented("http.Agent"); },
      ClientRequest: function () {
        throw notImplemented("http.ClientRequest constructor");
      },
      IncomingMessage: Readable,
      Server: function () { throw notImplemented("http.Server"); },
      ServerResponse: function () {
        throw notImplemented("http.ServerResponse");
      },
      createServer: function () {
        throw notImplemented((isHttps ? "https" : "http") + ".createServer");
      },
      request: function (url, options, callback) {
        return httpRequest(isHttps, url, options, callback);
      },
      get: function (url, options, callback) {
        var request = httpRequest(isHttps, url, options, callback);
        request.end();
        return request;
      },
      validateHeaderName: function () {},
      validateHeaderValue: function () {},
      maxHeaderSize: 16384
    };
  }
  var httpModule = makeHttpModule(false);
  var httpsModule = makeHttpModule(true);

  // ---- tty / readline / vm / misc stubs ----
  var ttyModule = {
    isatty: function (fd) {
      return !!(nodeInfo.isTTY && nodeInfo.isTTY[fd]);
    },
    ReadStream: function () { throw notImplemented("tty.ReadStream"); },
    WriteStream: function () { throw notImplemented("tty.WriteStream"); }
  };
  var readlineModule = {
    createInterface: function (options) {
      options = options || {};
      var input = options.input || stdinStream;
      var output = options.output;
      var rl = new EventEmitter();
      var buffer = "";
      var questionCallback = null;
      rl.setPrompt = function (prompt) { rl._prompt = prompt; };
      rl.prompt = function () {
        if (output && rl._prompt) output.write(rl._prompt);
      };
      rl.question = function (query, callback) {
        if (output) output.write(query);
        questionCallback = callback;
      };
      rl.close = function () {
        if (!rl._closed) {
          rl._closed = true;
          rl.emit("close");
        }
      };
      var lineQueue = [], lineWaiters = [], linesDone = false;
      rl._pushLine = function (line) {
        if (lineWaiters.length) lineWaiters.shift()(
          { value: line, done: false });
        else lineQueue.push(line);
      };
      rl._finishLines = function () {
        linesDone = true;
        while (lineWaiters.length)
          lineWaiters.shift()({ value: undefined, done: true });
      };
      rl[Symbol.asyncIterator] = function () {
        return {
          next: function () {
            if (lineQueue.length)
              return Promise.resolve(
                { value: lineQueue.shift(), done: false });
            if (linesDone)
              return Promise.resolve(
                { value: undefined, done: true });
            return new Promise(function (resolve) {
              lineWaiters.push(resolve);
            });
          },
          return: function () {
            rl.close();
            return Promise.resolve(
              { value: undefined, done: true });
          },
          [Symbol.asyncIterator]: function () { return this; }
        };
      };
      rl.write = function (data) {
        if (output) output.write(data);
      };
      function onData(chunk) {
        buffer += Buffer.isBuffer(chunk) ? chunk.toString() : String(chunk);
        var index;
        while ((index = buffer.indexOf("\n")) >= 0) {
          var line = buffer.slice(0, index).replace(/\r$/, "");
          buffer = buffer.slice(index + 1);
          if (questionCallback) {
            var cb = questionCallback;
            questionCallback = null;
            cb(line);
          } else {
            rl.emit("line", line);
            rl._pushLine(line);
          }
        }
      }
      input.on("data", onData);
      input.on("end", function () {
        if (buffer.length) {
          var lastLine = buffer.replace(/\r$/, "");
          if (questionCallback) questionCallback(lastLine);
          else {
            rl.emit("line", lastLine);
            rl._pushLine(lastLine);
          }
          buffer = "";
        }
        rl._finishLines();
        rl.close();
      });
      if (input.resume) input.resume();
      return rl;
    },
    clearLine: function () { return true; },
    clearScreenDown: function () { return true; },
    cursorTo: function () { return true; },
    moveCursor: function () { return true; }
  };
  var readlinePromisesModule = {
    createInterface: function (options) {
      var rl = readlineModule.createInterface(options);
      var callbackQuestion = rl.question;
      rl.question = function (query, callback) {
        if (typeof callback === "function")
          return callbackQuestion(query, callback);
        return new Promise(function (resolve) {
          callbackQuestion(query, resolve);
        });
      };
      return rl;
    },
    clearLine: readlineModule.clearLine,
    clearScreenDown: readlineModule.clearScreenDown,
    cursorTo: readlineModule.cursorTo,
    moveCursor: readlineModule.moveCursor
  };
  function VmScript(code, options) {
    this._code = String(code);
    this._filename = options && options.filename;
  }
  var vmScriptProto = {};
  iface("Script", VmScript, vmScriptProto);
  defMethod(vmScriptProto, "runInThisContext", function () {
    return (0, eval)(this._code);
  });
  var vmContexts = new WeakSet();
  var vmGlobalNames = [
    "globalThis", "console", "setTimeout", "clearTimeout",
    "setInterval", "clearInterval", "queueMicrotask", "Buffer",
    "process", "URL", "URLSearchParams", "TextEncoder", "TextDecoder",
    "crypto", "performance", "navigator", "fetch", "Headers",
    "Request", "Response", "Blob", "File", "FormData", "Event",
    "EventTarget", "CustomEvent", "MessageEvent", "CloseEvent",
    "ErrorEvent", "PromiseRejectionEvent", "AbortController",
    "AbortSignal", "DOMException", "atob", "btoa", "structuredClone",
    "reportError", "WebSocket", "PerformanceObserver", "scheduler",
    "ReadableStream", "WritableStream", "TransformStream",
    "MessageChannel", "MessagePort", "BroadcastChannel",
    "CompressionStream", "DecompressionStream", "URLPattern",
    "ByteLengthQueuingStrategy", "CountQueuingStrategy",
    "TextEncoderStream", "TextDecoderStream", "ImageData",
    "setImmediate", "clearImmediate", "require", "module", "exports",
    "__filename", "__dirname"
  ];
  function vmRun(code, sandbox) {
    sandbox = sandbox || {};
    if (!sandbox.globalThis) sandbox.globalThis = sandbox;
    var names = [];
    var seen = Object.create(null);
    Object.keys(sandbox).forEach(function (name) {
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) && !seen[name]) {
        seen[name] = true; names.push(name);
      }
    });
    vmGlobalNames.forEach(function (name) {
      if (!seen[name] && name in globalThis) {
        seen[name] = true; names.push(name);
      }
    });
    // var/function declarations in the script must land on the
    // sandbox: scan top-level-looking declarations and predeclare
    // them as parameters so assignments write through the sync-back.
    var declRe = /(?:^|[;{}\n])\s*(?:var|function)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
    var match;
    var text = String(code);
    while ((match = declRe.exec(text)) !== null) {
      if (!seen[match[1]]) { seen[match[1]] = true; names.push(match[1]); }
    }
    var assignRe = /(?:^|[;{}\n])\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*=(?!=)/g;
    while ((match = assignRe.exec(text)) !== null) {
      if (!seen[match[1]]) { seen[match[1]] = true; names.push(match[1]); }
    }
    var values = names.map(function (name) {
      if (name === "globalThis") return sandbox;
      return name in sandbox ? sandbox[name] : globalThis[name];
    });
    // var declarations become assignments to the predeclared
    // parameters so they sync back onto the sandbox.
    text = text.replace(/(^|[;{}\n(])\s*var\s+/g, "$1");
    var runner = indirectEval("(function(" + names.join(",") +
      ",__vmCode,__vmSandbox){ var __vmResult = eval(__vmCode);" +
      "return {result: __vmResult, values: {" + names.map(function (name) {
        return JSON.stringify(name) + ":" + name;
      }).join(",") + "}};})");
    var out = runner.apply(sandbox,
      values.concat([text, sandbox]));
    names.forEach(function (name) {
      if (name === "globalThis") return;
      var value = out.values[name];
      if (value !== undefined || name in sandbox ||
          vmGlobalNames.indexOf(name) < 0)
        sandbox[name] = value;
    });
    return out.result;
  }
  defMethod(vmScriptProto, "runInContext", function (context) {
    return vmRun(this._code, context);
  });
  defMethod(vmScriptProto, "runInNewContext", function (sandbox) {
    var box = sandbox || {};
    vmContexts.add(box);
    return vmRun(this._code, box);
  });
  var vmModule = {
    Script: VmScript,
    runInThisContext: function (code) { return (0, eval)(String(code)); },
    compileFunction: function (code, params) {
      return indirectEval("(function(" + (params || []).join(",") + "){" +
        code + "\n})");
    },
    createContext: function (sandbox) {
      var box = sandbox || {};
      vmContexts.add(box);
      if (!box.globalThis) box.globalThis = box;
      return box;
    },
    runInContext: function (code, context) {
      return vmRun(code, context);
    },
    runInNewContext: function (code, sandbox) {
      var box = sandbox || {};
      vmContexts.add(box);
      return vmRun(code, box);
    },
    isContext: function (sandbox) {
      if (!sandbox || typeof sandbox !== "object") {
        var err = new TypeError(
          'The "object" argument must be of type object. Received ' +
          (sandbox === null ? "null" : typeof sandbox));
        err.code = "ERR_INVALID_ARG_TYPE";
        throw err;
      }
      return vmContexts.has(sandbox);
    },
    measureMemory: function () {
      return Promise.resolve({
        total: { jsMemoryEstimate: 0, jsMemoryRange: [0, 0] },
        current: { jsMemoryEstimate: 0, jsMemoryRange: [0, 0] },
        other: []
      });
    }
  };
  function stubModule(name, methods) {
    var mod = {};
    methods.forEach(function (method) {
      mod[method] = function () {
        throw notImplemented(name + "." + method);
      };
    });
    return mod;
  }
  var childProcessModule = stubModule("child_process",
    ["spawn", "spawnSync", "exec", "execSync", "execFile",
     "execFileSync", "fork"]);
  var clusterModule = Object.assign(
    stubModule("cluster", ["fork", "setupPrimary", "setupMaster"]),
    { isPrimary: true, isMaster: true, isWorker: false, workers: {} });
  var dgramModule = stubModule("dgram", ["createSocket"]);
  var tlsModule = stubModule("tls",
    ["connect", "createServer", "createSecureContext"]);
  var http2Module = stubModule("http2",
    ["connect", "createServer", "createSecureServer"]);
  var inspectorModule = stubModule("inspector",
    ["open", "close", "url", "waitForDebugger"]);
  inspectorModule.Session = function () {
    throw notImplemented("inspector.Session");
  };
  var replModule = stubModule("repl", ["start"]);
  var v8Module = stubModule("v8",
    ["serialize", "deserialize", "getHeapStatistics",
     "setFlagsFromString", "takeCoverage", "stopCoverage"]);
  var workerThreadsModule = {
    isMainThread: true,
    parentPort: null,
    workerData: null,
    threadId: 0,
    resourceLimits: {},
    Worker: function () { throw notImplemented("worker_threads.Worker"); },
    MessageChannel: MessageChannel,
    MessagePort: MessagePort,
    BroadcastChannel: BroadcastChannel,
    receiveMessageOnPort: function () {
      throw notImplemented("worker_threads.receiveMessageOnPort");
    },
    markAsUntransferable: function () {},
    moveMessagePortToContext: function () {
      throw notImplemented("worker_threads.moveMessagePortToContext");
    }
  };
  function AsyncLocalStorage() { this._store = undefined; }
  var alsProto = {};
  iface("AsyncLocalStorage", AsyncLocalStorage, alsProto);
  defMethod(alsProto, "run", function (store, callback) {
    var previous = this._store;
    this._store = store;
    try {
      return callback.apply(null, [].slice.call(arguments, 2));
    } finally {
      // Async continuations after an await lose the store
      // (documented partial; no async context tracking).
      this._store = previous;
    }
  });
  defMethod(alsProto, "getStore", function () { return this._store; });
  defMethod(alsProto, "enterWith", function (store) {
    this._store = store;
  });
  defMethod(alsProto, "disable", function () {
    this._store = undefined;
  });
  defMethod(alsProto, "exit", function (callback) {
    return this.run(undefined, callback);
  });
  AsyncLocalStorage.bind = function (fn) { return fn; };
  AsyncLocalStorage.snapshot = function () {
    return function (fn) { return fn(); };
  };
  var asyncHooksModule = {
    AsyncLocalStorage: AsyncLocalStorage,
    AsyncResource: function (type) { this.type = type; },
    executionAsyncId: function () { return 0; },
    triggerAsyncId: function () { return 0; },
    executionAsyncResource: function () { return {}; },
    createHook: function () {
      return { enable: function () { return this; },
               disable: function () { return this; } };
    }
  };
  asyncHooksModule.AsyncResource.prototype.runInAsyncScope =
    function (fn, thisArg) {
      return fn.apply(thisArg, [].slice.call(arguments, 2));
    };
  asyncHooksModule.AsyncResource.prototype.bind = function (fn) {
    return fn;
  };
  var perfHooksModule = {
    performance: performanceObj,
    PerformanceObserver: PerformanceObserver,
    PerformanceEntry: PerformanceEntry,
    constants: {},
    monitorEventLoopDelay: function (options) {
      var resolution = options && options.resolution
        ? Number(options.resolution) : 10;
      var samples = [], timer = null, last = 0;
      var histogram = {
        enable: function () {
          if (timer) return true;
          last = performanceObj.now();
          timer = setIntervalFn(function () {
            var now = performanceObj.now();
            var delay = Math.max(0, now - last - resolution);
            samples.push(delay * 1e6);
            last = now;
          }, resolution);
          if (timer && timer.unref) timer.unref();
          return true;
        },
        disable: function () {
          if (timer) clearTimer(timer);
          timer = null;
          return true;
        },
        reset: function () { samples = []; },
        percentile: function (p) {
          if (!samples.length) return 0;
          var sorted = samples.slice().sort(function (a, b) {
            return a - b;
          });
          var index = Math.min(sorted.length - 1,
            Math.floor((Number(p) / 100) * sorted.length));
          return sorted[index];
        },
        percentiles: new Map()
      };
      Object.defineProperties(histogram, {
        min: { enumerable: true, get: function () {
          return samples.length ? Math.min.apply(null, samples) : 0;
        } },
        max: { enumerable: true, get: function () {
          return samples.length ? Math.max.apply(null, samples) : 0;
        } },
        mean: { enumerable: true, get: function () {
          if (!samples.length) return 0;
          return samples.reduce(function (a, b) { return a + b; }, 0) /
            samples.length;
        } },
        stddev: { enumerable: true, get: function () {
          if (!samples.length) return 0;
          var mean = histogram.mean;
          var variance = samples.reduce(function (sum, value) {
            return sum + Math.pow(value - mean, 2);
          }, 0) / samples.length;
          return Math.sqrt(variance);
        } },
        exceeds: { enumerable: true, get: function () { return 0; } },
        count: { enumerable: true, get: function () {
          return samples.length;
        } }
      });
      return histogram;
    }
  };
  var diagnosticsChannelModule = {
    channel: function (name) {
      return {
        name: name, hasSubscribers: false,
        publish: function () {}, subscribe: function () {},
        unsubscribe: function () {}, bindStore: function () {},
        unbindStore: function () {}, runStores: function (ctx, fn) {
          return fn();
        }
      };
    },
    hasSubscribers: function () { return false; },
    subscribe: function () {}, unsubscribe: function () {},
    tracingChannel: function () {
      throw notImplemented("diagnostics_channel.tracingChannel");
    }
  };
  var traceEventsModule = {
    createTracing: function () {
      return { enabled: false, enable: function () {},
               disable: function () {} };
    },
    getEnabledCategories: function () { return ""; }
  };

  // ---- CommonJS require + resolution ----
  var moduleCache = Object.create(null);
  var mainModule = null;
  function packageJsonAt(dir) {
    var pkgPath = pathModule.join(dir, "package.json");
    var data = readTextFileInternal(pkgPath);
    if (data === null) return null;
    try { return JSON.parse(data); }
    catch (e) {
      var err = new SyntaxError("Error parsing " + pkgPath + ": " +
        e.message);
      err.code = "ERR_INVALID_PACKAGE_CONFIG";
      throw err;
    }
  }
  function fileFormat(filename) {
    if (filename.endsWith(".mjs")) return "module";
    if (filename.endsWith(".cjs")) return "commonjs";
    if (filename.endsWith(".json")) return "json";
    if (filename.endsWith(".node")) return "addon";
    if (filename.endsWith(".js")) {
      var dir = pathModule.dirname(filename);
      while (true) {
        var pkg = packageJsonAt(dir);
        if (pkg) return pkg.type === "module" ? "module" : "commonjs";
        var parent = pathModule.dirname(dir);
        if (parent === dir) return "commonjs";
        dir = parent;
      }
    }
    return "commonjs";
  }
  function isFilePath(p) {
    var stat = statSyncInternal(p, true);
    return !!stat && stat.isFile();
  }
  function isDirectoryPath(p) {
    var stat = statSyncInternal(p, true);
    return !!stat && stat.isDirectory();
  }
  function loadAsFile(p) {
    if (isFilePath(p)) return p;
    var extensions = [".js", ".json", ".mjs", ".cjs"];
    for (var i = 0; i < extensions.length; i++) {
      if (isFilePath(p + extensions[i])) return p + extensions[i];
    }
    return null;
  }
  function resolveExportsTarget(exportsField, subpath, conditions) {
    if (typeof exportsField === "string") {
      return subpath === "." ? exportsField : null;
    }
    if (!exportsField || typeof exportsField !== "object") return null;
    var keys = Object.keys(exportsField);
    var hasSubpaths = keys.some(function (k) { return k.startsWith("."); });
    if (!hasSubpaths) {
      if (subpath !== ".") return null;
      return resolveCondition(exportsField, conditions);
    }
    if (Object.prototype.hasOwnProperty.call(exportsField, subpath))
      return resolveCondition(exportsField[subpath], conditions);
    // "./features/*": "./src/features/*.js" pattern (basic)
    var best = null;
    keys.forEach(function (key) {
      var star = key.indexOf("*");
      if (star < 0) return;
      var prefix = key.slice(0, star);
      var suffix = key.slice(star + 1);
      if (subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
        var capture = subpath.slice(prefix.length,
          subpath.length - suffix.length);
        var target = resolveCondition(exportsField[key], conditions);
        if (typeof target === "string")
          best = target.replace("*", capture);
      }
    });
    return best;
  }
  function resolveCondition(value, conditions) {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        var resolved = resolveCondition(value[i], conditions);
        if (resolved) return resolved;
      }
      return null;
    }
    if (value && typeof value === "object") {
      var keys = Object.keys(value);
      for (var j = 0; j < keys.length; j++) {
        if (conditions.indexOf(keys[j]) >= 0 || keys[j] === "default") {
          var inner = resolveCondition(value[keys[j]], conditions);
          if (inner) return inner;
        }
      }
    }
    return null;
  }
  function loadAsDirectory(p, conditions) {
    if (!isDirectoryPath(p)) return null;
    var pkg = packageJsonAt(p);
    if (pkg) {
      if (pkg.exports !== undefined) {
        var target = resolveExportsTarget(pkg.exports, ".", conditions);
        if (target) {
          var resolved = loadAsFile(pathModule.join(p, target));
          if (resolved) return resolved;
        }
      }
      if (typeof pkg.main === "string" && pkg.main) {
        var mainPath = pathModule.join(p, pkg.main);
        var asFile = loadAsFile(mainPath);
        if (asFile) return asFile;
        var asDir = loadAsDirectory(mainPath, conditions);
        if (asDir) return asDir;
      }
    }
    return loadAsFile(pathModule.join(p, "index"));
  }
  function nodeModulePaths(fromDir) {
    var paths = [];
    var dir = pathModule.resolve(fromDir);
    while (true) {
      if (pathModule.basename(dir) !== "node_modules")
        paths.push(pathModule.join(dir, "node_modules"));
      var parent = pathModule.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    return paths;
  }
  function splitPackageName(request) {
    var parts = request.split("/");
    if (request.startsWith("@")) {
      return {
        name: parts.slice(0, 2).join("/"),
        subpath: parts.length > 2 ? "./" + parts.slice(2).join("/") : "."
      };
    }
    return {
      name: parts[0],
      subpath: parts.length > 1 ? "./" + parts.slice(1).join("/") : "."
    };
  }
  function resolveBareSpecifier(request, fromDir, conditions) {
    var split = splitPackageName(request);
    var searchPaths = nodeModulePaths(fromDir);
    for (var i = 0; i < searchPaths.length; i++) {
      var packageDir = pathModule.join(searchPaths[i], split.name);
      if (!isDirectoryPath(packageDir)) continue;
      var pkg = packageJsonAt(packageDir);
      if (pkg && pkg.exports !== undefined) {
        var target = resolveExportsTarget(pkg.exports, split.subpath,
          conditions);
        if (target === null) {
          var err = new Error("Package subpath '" + split.subpath +
            "' is not defined by \"exports\" in " +
            pathModule.join(packageDir, "package.json"));
          err.code = "ERR_PACKAGE_PATH_NOT_EXPORTED";
          throw err;
        }
        var resolved = loadAsFile(pathModule.join(packageDir, target));
        if (resolved) return resolved;
        continue;
      }
      if (split.subpath === ".") {
        var main = loadAsDirectory(packageDir, conditions);
        if (main) return main;
      } else {
        var sub = loadAsFile(pathModule.join(packageDir,
          split.subpath.slice(2)));
        if (sub) return sub;
        var subDir = loadAsDirectory(pathModule.join(packageDir,
          split.subpath.slice(2)), conditions);
        if (subDir) return subDir;
      }
    }
    return null;
  }
  function moduleNotFound(request, parentFilename) {
    var err = new Error("Cannot find module '" + request + "'" +
      (parentFilename
        ? "\nRequire stack:\n- " + parentFilename : ""));
    err.code = "MODULE_NOT_FOUND";
    err.requireStack = parentFilename ? [parentFilename] : [];
    return err;
  }
  var REQUIRE_CONDITIONS = ["node", "require", "default"];
  var IMPORT_CONDITIONS = ["node", "import", "default"];
  function resolveRequest(request, fromDir, conditions,
                          parentFilename) {
    conditions = conditions || REQUIRE_CONDITIONS;
    if (typeof request !== "string")
      throw invalidArgType("id", "string", request);
    var builtinName = request.startsWith("node:")
      ? request.slice(5) : request;
    if (request === "test" || request === "sqlite" ||
        request === "sea") builtinName = "__plain_" + request + "__";
    if (Object.prototype.hasOwnProperty.call(nodeBuiltins, builtinName))
      return { builtin: builtinName };
    if (request.startsWith("node:")) {
      var builtinErr = new Error(
        "No such built-in module: " + request);
      builtinErr.code = "ERR_UNKNOWN_BUILTIN_MODULE";
      throw builtinErr;
    }
    var resolved = null;
    if (request.startsWith("./") || request.startsWith("../") ||
        request === "." || request === ".." ||
        pathModule.isAbsolute(request)) {
      var base = pathModule.resolve(fromDir, request);
      resolved = loadAsFile(base) || loadAsDirectory(base, conditions);
    } else if (request.startsWith("file:")) {
      var filePath = fileURLToPath(request);
      resolved = loadAsFile(filePath) ||
        loadAsDirectory(filePath, conditions);
    } else {
      resolved = resolveBareSpecifier(request, fromDir, conditions);
    }
    if (!resolved) throw moduleNotFound(request, parentFilename);
    // Canonicalise symlinks like Node (realpath), best effort.
    var real = nodeHostJson(9032, 0, b64OfString(resolved), "");
    if (!real.error && real.path) resolved = stringOfB64(real.path);
    return { filename: resolved };
  }
  function Module(id, parent) {
    this.id = id;
    this.path = id ? pathModule.dirname(id) : "";
    this.exports = {};
    this.filename = id;
    this.loaded = false;
    this.children = [];
    this.paths = id ? nodeModulePaths(this.path) : [];
    this.parent = parent || null;
  }
  var moduleProto = {};
  iface("Module", Module, moduleProto);
  defMethod(moduleProto, "require", function (request) {
    return makeRequire(pathModule.dirname(this.filename || processObj.cwd()),
      this)(request);
  });
  Module._cache = moduleCache;
  Module._extensions = {
    ".js": function () {}, ".json": function () {},
    ".node": function () {}
  };
  Module._nodeModulePaths = nodeModulePaths;
  Module.builtinModules = null; // filled with registry below
  Module.createRequire = null;
  Module.wrap = function (script) {
    return "(function (exports, require, module, __filename, __dirname) { " +
      script + "\n});";
  };
  Module.wrapper = [
    "(function (exports, require, module, __filename, __dirname) { ",
    "\n});"
  ];
  function loadModuleFile(filename, parent) {
    var cached = moduleCache[filename];
    if (cached) return cached.exports;
    var format = fileFormat(filename);
    var mod = new Module(filename, parent);
    moduleCache[filename] = mod;
    try {
      if (format === "json") {
        var data = readTextFileInternal(filename);
        if (data === null) throw moduleNotFound(filename, parent && parent.filename);
        mod.exports = JSON.parse(data);
      } else if (format === "module") {
        var err = new Error("require() of ES Module " + filename +
          " not supported. Instead change the require of " + filename +
          " to a dynamic import().");
        err.code = "ERR_REQUIRE_ESM";
        throw err;
      } else if (format === "addon") {
        throw notImplemented("native addon loading (.node)");
      } else {
        var code = readTextFileInternal(filename);
        if (code === null) throw moduleNotFound(filename, parent && parent.filename);
        if (code.startsWith("#!")) {
          var newline = code.indexOf("\n");
          code = newline >= 0 ? code.slice(newline) : "";
        }
        var wrapper = indirectEval(Module.wrap(code));
        var requireFn = makeRequire(pathModule.dirname(filename), mod);
        wrapper.call(mod.exports, mod.exports, requireFn, mod,
          filename, pathModule.dirname(filename));
      }
    } catch (e) {
      delete moduleCache[filename];
      throw e;
    }
    mod.loaded = true;
    return mod.exports;
  }
  function makeRequire(fromDir, parentModule) {
    var parentFilename = parentModule && parentModule.filename;
    function requireFn(request) {
      var resolved = resolveRequest(request, fromDir,
        REQUIRE_CONDITIONS, parentFilename);
      if (resolved.builtin) return nodeBuiltins[resolved.builtin];
      return loadModuleFile(resolved.filename, parentModule);
    }
    requireFn.resolve = function (request) {
      var resolved = resolveRequest(request, fromDir,
        REQUIRE_CONDITIONS, parentFilename);
      return resolved.builtin ? resolved.builtin : resolved.filename;
    };
    requireFn.resolve.paths = function (request) {
      if (Object.prototype.hasOwnProperty.call(nodeBuiltins,
          request.startsWith("node:") ? request.slice(5) : request))
        return null;
      return nodeModulePaths(fromDir);
    };
    requireFn.cache = moduleCache;
    requireFn.extensions = Module._extensions;
    Object.defineProperty(requireFn, "main", {
      get: function () { return mainModule; },
      enumerable: true, configurable: true
    });
    return requireFn;
  }
  function createRequire(filenameOrUrl) {
    var filename = filenameOrUrl instanceof URL ||
      (typeof filenameOrUrl === "string" &&
       filenameOrUrl.startsWith("file:"))
      ? fileURLToPath(filenameOrUrl)
      : String(filenameOrUrl);
    var dir = filename.endsWith("/")
      ? filename : pathModule.dirname(pathModule.resolve(filename));
    return makeRequire(dir,
      { filename: pathModule.resolve(filename) });
  }
  Module.createRequire = createRequire;

  // ---- builtin registry ----
  var eventsModule = EventEmitter;
  eventsModule.EventEmitter = EventEmitter;
  eventsModule.once = eeOncePromise;
  Object.defineProperty(eventsModule, "captureRejections", {
    get: function () { return captureRejectionsValue; },
    set: function (value) { captureRejectionsValue = !!value; },
    enumerable: true, configurable: true
  });
  eventsModule.addAbortListener = function (signal, listener) {
    signal.addEventListener("abort", listener, { once: true });
    return {
      [Symbol.dispose]: function () {
        signal.removeEventListener("abort", listener);
      }
    };
  };
  eventsModule.on = function (emitter, name, options) {
    var queue = [], waiters = [], done = false, failure = null;
    function onEvent() {
      var value = [].slice.call(arguments);
      if (waiters.length) waiters.shift()({ value: value, done: false });
      else queue.push(value);
    }
    function onError(err) {
      failure = err;
      cleanup();
      while (waiters.length) waiters.shift()(null, err);
    }
    function cleanup() {
      emitter.removeListener(name, onEvent);
      if (name !== "error") emitter.removeListener("error", onError);
    }
    emitter.on(name, onEvent);
    if (name !== "error") emitter.on("error", onError);
    if (options && options.signal) {
      if (options.signal.aborted) onError(options.signal.reason);
      else options.signal.addEventListener("abort", function () {
        onError(options.signal.reason);
      }, { once: true });
    }
    var iterator = {
      next: function () {
        if (queue.length)
          return Promise.resolve({ value: queue.shift(), done: false });
        if (failure) return Promise.reject(failure);
        if (done) return Promise.resolve({ value: undefined, done: true });
        return new Promise(function (resolve, reject) {
          waiters.push(function (result, err) {
            if (err) reject(err); else resolve(result);
          });
        });
      },
      return: function () {
        done = true;
        cleanup();
        while (waiters.length)
          waiters.shift()({ value: undefined, done: true });
        return Promise.resolve({ value: undefined, done: true });
      },
      throw: function (err) {
        done = true;
        cleanup();
        return Promise.reject(err);
      }
    };
    iterator[Symbol.asyncIterator] = function () { return iterator; };
    return iterator;
  };
  eventsModule.errorMonitor = Symbol.for("events.errorMonitor");
  eventsModule.captureRejectionSymbol =
    Symbol.for("nodejs.rejection");
  Object.defineProperty(eventsModule, "defaultMaxListeners", {
    get: function () { return defaultMaxListenersValue; },
    set: function (value) { defaultMaxListenersValue = value; },
    enumerable: true, configurable: true
  });
  eventsModule.setMaxListeners = function (n) {
    defaultMaxListenersValue = n;
  };
  eventsModule.getMaxListeners = function (emitter) {
    return emitter && emitter.getMaxListeners
      ? emitter.getMaxListeners() : defaultMaxListenersValue;
  };
  eventsModule.listenerCount = EventEmitter.listenerCount;
  function EventEmitterAsyncResource(options) {
    EventEmitter.call(this);
    this.asyncResource = options || {};
  }
  var eearProto = Object.create(eventEmitterProto);
  iface("EventEmitterAsyncResource", EventEmitterAsyncResource, eearProto);
  eventsModule.EventEmitterAsyncResource = EventEmitterAsyncResource;
  eventsModule.init = function () { EventEmitter.call(this); };
  eventsModule.usingDomains = false;
  Object.defineProperty(EventEmitter, "prototype",
    { enumerable: false });
  eventsModule.getEventListeners = function (emitter, type) {
    return emitter.listeners(type);
  };
  // ---- node:test (round 151) ----
  var testRegistry = [];
  var testHooks = { before: [], after: [], beforeEach: [], afterEach: [] };
  var testRunScheduled = false;
  var testCount = 0;
  function testContext(name) {
    return {
      name: name,
      assert: assertModule,
      diagnostic: function () {},
      skip: function () {},
      todo: function () {},
      test: function (subName, fn) { return registerTest(subName, fn); },
      before: function (fn) { testHooks.before.push(fn); },
      after: function (fn) { testHooks.after.push(fn); },
      beforeEach: function (fn) { testHooks.beforeEach.push(fn); },
      afterEach: function (fn) { testHooks.afterEach.push(fn); },
      mock: testMock,
      signal: new AbortController().signal
    };
  }
  function registerTest(name, options, fn, flags) {
    if (typeof name === "function") { fn = name; name = fn.name || "test"; }
    if (typeof options === "function") { fn = options; options = {}; }
    var entry = {
      name: String(name || "test"), fn: fn,
      skip: !!(flags && flags.skip) || !!(options && options.skip),
      todo: !!(flags && flags.todo) || !!(options && options.todo),
      only: !!(flags && flags.only)
    };
    testRegistry.push(entry);
    scheduleTestRun();
    return Promise.resolve();
  }
  function scheduleTestRun() {
    if (testRunScheduled) return;
    testRunScheduled = true;
    queueTask(function () {
      // Let the registering script finish first.
      setTimeoutFn(runRegisteredTests, 0);
    });
  }
  async function runRegisteredTests() {
    var entries = testRegistry.splice(0);
    testRunScheduled = false;
    var only = entries.filter(function (e) { return e.only; });
    if (only.length) entries = only;
    consoleObj.log("TAP version 13");
    for (var i = 0; i < testHooks.before.length; i++)
      await testHooks.before[i]();
    var passed = 0, failed = 0, skipped = 0, todo = 0;
    for (var j = 0; j < entries.length; j++) {
      var entry = entries[j];
      testCount++;
      if (entry.skip) {
        skipped++;
        consoleObj.log("ok " + testCount + " - " + entry.name + " # SKIP");
        continue;
      }
      if (entry.todo || typeof entry.fn !== "function") {
        todo++;
        consoleObj.log("ok " + testCount + " - " + entry.name + " # TODO");
        continue;
      }
      try {
        for (var b = 0; b < testHooks.beforeEach.length; b++)
          await testHooks.beforeEach[b]();
        await entry.fn(testContext(entry.name));
        for (var a = 0; a < testHooks.afterEach.length; a++)
          await testHooks.afterEach[a]();
        passed++;
        consoleObj.log("ok " + testCount + " - " + entry.name);
      } catch (e) {
        failed++;
        consoleObj.log("not ok " + testCount + " - " + entry.name);
        consoleObj.log("  ---");
        consoleObj.log("  error: " + (e && e.message || e));
        consoleObj.log("  ...");
      }
    }
    for (var k = 0; k < testHooks.after.length; k++)
      await testHooks.after[k]();
    consoleObj.log("1.." + testCount);
    consoleObj.log("# tests " + testCount);
    consoleObj.log("# suites 0");
    consoleObj.log("# pass " + passed);
    consoleObj.log("# fail " + failed);
    consoleObj.log("# cancelled 0");
    consoleObj.log("# skipped " + skipped);
    consoleObj.log("# todo " + todo);
    if (failed) processObj.exitCode = 1;
  }
  var testMock = {
    fn: function (impl) {
      var calls = [];
      function mockFn() {
        var args = [].slice.call(arguments);
        var result, error;
        try {
          result = impl ? impl.apply(this, args) : undefined;
        } catch (e) { error = e; }
        calls.push({ arguments: args, result: result, error: error,
                     this: this, target: undefined });
        if (error) throw error;
        return result;
      }
      mockFn.mock = {
        calls: calls,
        callCount: function () { return calls.length; },
        resetCalls: function () { calls.length = 0; },
        restore: function () {}
      };
      return mockFn;
    },
    method: function (object, methodName, impl) {
      var original = object[methodName];
      var mocked = testMock.fn(impl || original);
      object[methodName] = mocked;
      mocked.mock.restore = function () { object[methodName] = original; };
      return mocked;
    },
    timers: {
      enable: function () {}, reset: function () {},
      tick: function () {}, runAll: function () {}, setTime: function () {}
    }
  };
  function testModule(name, options, fn) {
    return registerTest(name, options, fn);
  }
  testModule.test = testModule;
  testModule.it = testModule;
  testModule.describe = function (name, options, fn) {
    if (typeof options === "function") { fn = options; options = {}; }
    if (typeof fn === "function") fn();
    return Promise.resolve();
  };
  testModule.suite = testModule.describe;
  testModule.before = function (fn) { testHooks.before.push(fn); };
  testModule.after = function (fn) { testHooks.after.push(fn); };
  testModule.beforeEach = function (fn) { testHooks.beforeEach.push(fn); };
  testModule.afterEach = function (fn) { testHooks.afterEach.push(fn); };
  testModule.skip = function (name, options, fn) {
    return registerTest(name, options, fn, { skip: true });
  };
  testModule.todo = function (name, options, fn) {
    return registerTest(name, options, fn, { todo: true });
  };
  testModule.only = function (name, options, fn) {
    return registerTest(name, options, fn, { only: true });
  };
  testModule.expectFailure = function (name, options, fn) {
    return registerTest(name, options, fn);
  };
  testModule.assert = assertModule;
  testModule.mock = testMock;
  testModule.snapshot = {
    setResolveSnapshotPath: function () {},
    setDefaultSnapshotSerializers: function () {}
  };
  testModule.getTestContext = function () { return testContext(""); };
  testModule.run = function () {
    throw notImplemented("node:test run() file runner");
  };
  var nodeBuiltins = {
    assert: assertModule,
    "assert/strict": assertStrictModule,
    async_hooks: asyncHooksModule,
    buffer: bufferModule,
    child_process: childProcessModule,
    cluster: clusterModule,
    console: consoleObj,
    constants: fsConstants,
    crypto: cryptoModule,
    dgram: dgramModule,
    diagnostics_channel: diagnosticsChannelModule,
    dns: dnsModule,
    "dns/promises": dnsModule.promises,
    domain: stubModule("domain", ["create"]),
    events: eventsModule,
    fs: fsModule,
    "fs/promises": fsPromises,
    http: httpModule,
    http2: http2Module,
    https: httpsModule,
    inspector: inspectorModule,
    module: null, // filled below
    net: netModule,
    os: osModule,
    path: pathModule,
    "path/posix": pathPosix,
    "path/win32": pathWin32,
    perf_hooks: perfHooksModule,
    process: processObj,
    punycode: {
      encode: function (input) { return punyEncode(String(input)); },
      decode: function (input) { return punyDecode(String(input)); },
      toASCII: function (domain) {
        return String(domain).split(".").map(function (label) {
          return /[^\x00-\x7f]/.test(label)
            ? "xn--" + punyEncode(label) : label;
        }).join(".");
      },
      toUnicode: function (domain) {
        return domainToUnicodeInternal(String(domain));
      },
      ucs2: {
        decode: function (input) {
          var out = [];
          var text = String(input);
          for (var i = 0; i < text.length;) {
            var cp = text.codePointAt(i);
            out.push(cp);
            i += cp > 0xffff ? 2 : 1;
          }
          return out;
        },
        encode: function (codePoints) {
          return Array.from(codePoints, function (cp) {
            return String.fromCodePoint(cp);
          }).join("");
        }
      },
      version: "2.1.0"
    },
    querystring: querystringModule,
    readline: readlineModule,
    "readline/promises": readlinePromisesModule,
    repl: replModule,
    stream: streamModule,
    "stream/promises": streamModule.promises,
    "stream/web": {
      ReadableStream: ReadableStream, WritableStream: WritableStream,
      TransformStream: TransformStream,
      ReadableStreamDefaultReader: ReadableStreamDefaultReader,
      WritableStreamDefaultWriter: WritableStreamDefaultWriter,
      ByteLengthQueuingStrategy: ByteLengthQueuingStrategy,
      CountQueuingStrategy: CountQueuingStrategy,
      TextEncoderStream: TextEncoderStream,
      TextDecoderStream: TextDecoderStream
    },
    "stream/consumers": {
      text: function (stream) {
        return collectStream(stream).then(function (buf) {
          return buf.toString();
        });
      },
      json: function (stream) {
        return collectStream(stream).then(function (buf) {
          return JSON.parse(buf.toString());
        });
      },
      buffer: function (stream) { return collectStream(stream); },
      arrayBuffer: function (stream) {
        return collectStream(stream).then(function (buf) {
          return buf.buffer.slice(buf.byteOffset,
            buf.byteOffset + buf.byteLength);
        });
      },
      blob: function (stream) {
        return collectStream(stream).then(function (buf) {
          return new Blob([buf]);
        });
      }
    },
    string_decoder: stringDecoderModule,
    sys: utilModule,
    timers: timersModule,
    "timers/promises": timersPromises,
    tls: tlsModule,
    trace_events: traceEventsModule,
    test: testModule,
    tty: ttyModule,
    url: urlModule,
    util: utilModule,
    "util/types": utilTypesObj,
    v8: v8Module,
    vm: vmModule,
    wasi: stubModule("wasi", ["WASI"]),
    worker_threads: workerThreadsModule,
    zlib: zlibModule
  };
  function collectStream(stream) {
    return new Promise(function (resolve, reject) {
      var chunks = [];
      stream.on("data", function (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk
          : Buffer.from(String(chunk)));
      });
      stream.on("end", function () { resolve(Buffer.concat(chunks)); });
      stream.on("error", reject);
    });
  }
  var builtinNames = Object.keys(nodeBuiltins).sort();
  Module.builtinModules = builtinNames.slice();
  var moduleModule = {
    builtinModules: builtinNames.slice(),
    createRequire: createRequire,
    Module: Module,
    _nodeModulePaths: nodeModulePaths,
    _cache: moduleCache,
    _extensions: Module._extensions,
    wrap: Module.wrap,
    wrapper: Module.wrapper,
    globalPaths: [],
    isBuiltin: function (name) {
      var stripped = String(name).startsWith("node:")
        ? String(name).slice(5) : String(name);
      return Object.prototype.hasOwnProperty.call(nodeBuiltins, stripped);
    },
    syncBuiltinESMExports: function () {},
    findSourceMap: function () { return undefined; },
    register: function () { throw notImplemented("module.register"); },
    runMain: function () { throw notImplemented("module.runMain"); }
  };
  function ModuleExport(id, parent) {
    return new Module(id, parent);
  }
  Object.assign(ModuleExport, moduleModule);
  Object.defineProperty(ModuleExport, "name", { value: "Module" });
  ModuleExport.Module = Module;
  ModuleExport.builtinModules = builtinNames.slice();
  nodeBuiltins.module = ModuleExport;
  streamModule.web = nodeBuiltins["stream/web"];

  // ---- ESM interop (cli.tok prefetch + synthetic modules) ----
  function syntheticModuleSource(getterExpr, namedExports) {
    var lines = ["const m = " + getterExpr + ";",
                 "export default m;"];
    var seen = Object.create(null);
    namedExports.forEach(function (name) {
      if (name === "default" || seen[name]) return;
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) return;
      seen[name] = true;
      lines.push("export const " + name + " = m[" +
        JSON.stringify(name) + "];");
    });
    return lines.join("\n");
  }
  function builtinModuleSource(name) {
    var mod = nodeBuiltins[name];
    if (mod === undefined) return "";
    var keys = mod !== null &&
      (typeof mod === "object" || typeof mod === "function")
      ? Object.keys(mod) : [];
    return syntheticModuleSource(
      "globalThis.__tokNodeBuiltin(" + JSON.stringify(name) + ")", keys);
  }
  function cjsNamedExports(source) {
    var names = [];
    var match;
    var re1 = /(?:^|[^\w$.])exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g;
    while ((match = re1.exec(source)) !== null) names.push(match[1]);
    var re2 = /module\.exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g;
    while ((match = re2.exec(source)) !== null) names.push(match[1]);
    var re3 = /Object\.defineProperty\(\s*(?:module\.)?exports\s*,\s*["']([A-Za-z_$][A-Za-z0-9_$]*)["']/g;
    while ((match = re3.exec(source)) !== null) names.push(match[1]);
    var re4 = /module\.exports\s*=\s*\{([^}]*)\}/;
    var objectMatch = source.match(re4);
    if (objectMatch) {
      objectMatch[1].split(",").forEach(function (part) {
        var key = part.trim().match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s*(:|$)/);
        if (key) names.push(key[1]);
      });
    }
    return names;
  }
  function esmSourceForFile(filename) {
    var format = fileFormat(filename);
    if (format === "module") {
      var data = readTextFileInternal(filename);
      return data === null ? "" : data;
    }
    if (format === "json") {
      var jsonData = readTextFileInternal(filename);
      if (jsonData === null) return "";
      var keys = [];
      try {
        var parsed = JSON.parse(jsonData);
        if (parsed && typeof parsed === "object")
          keys = Object.keys(parsed);
      } catch (e) { /* load will surface the parse error */ }
      return syntheticModuleSource(
        "globalThis.__tokNodeRequireFile(" +
        JSON.stringify(filename) + ")", keys);
    }
    if (format === "addon") return "";
    var source = readTextFileInternal(filename);
    var names = source === null ? [] : cjsNamedExports(source);
    return syntheticModuleSource(
      "globalThis.__tokNodeRequireFile(" +
      JSON.stringify(filename) + ")", names);
  }
  // Called by cli.tok for every string literal that might be a
  // module specifier. Returns "canonicalSpec\nsource" or "".
  function resolveEsmForCli(spec, referrerSpec) {
    try {
      var builtinName = spec.startsWith("node:") ? spec.slice(5) : spec;
      if (Object.prototype.hasOwnProperty.call(nodeBuiltins, builtinName))
        return spec + "\n" + builtinModuleSource(builtinName);
      if (spec.startsWith("node:") || spec.startsWith("data:") ||
          spec.startsWith("http:") || spec.startsWith("https:"))
        return "";
      var referrerDir = processObj.cwd();
      if (referrerSpec) {
        var referrerPath = referrerSpec.startsWith("file:")
          ? fileURLToPath(referrerSpec) : referrerSpec;
        referrerDir = pathModule.dirname(referrerPath);
      }
      var resolved = resolveRequest(spec, referrerDir,
        IMPORT_CONDITIONS);
      if (resolved.builtin)
        return spec + "\n" + builtinModuleSource(resolved.builtin);
      var source = esmSourceForFile(resolved.filename);
      if (!source) return "";
      return pathToFileURL(resolved.filename).href + "\n" + source;
    } catch (e) {
      return "";
    }
  }

  // ---- event loop wrapper: immediates, stdin, signals,
  // beforeExit / exit ----
  var originalLoopStep = loopStep;
  var beforeExitFired = false;
  loopStep = function () {
    var sig = host(9053, 0);
    if (sig && SIGNAL_NAMES[sig]) {
      beforeExitFired = false;
      processObj.emit(SIGNAL_NAMES[sig]);
      return 1;
    }
    while (immediates.length && immediates[0].cleared)
      immediates.shift();
    if (immediates.length) {
      var rec = immediates.shift();
      beforeExitFired = false;
      // Node invokes the callback with the Immediate handle
      // as `this`
      try { rec.callback.apply(rec.obj, rec.args); }
      catch (e) { pendingUncaught.push(e); }
      return 1;
    }
    if (pollStdin()) {
      beforeExitFired = false;
      return 1;
    }
    var step = originalLoopStep();
    if (step !== 0) {
      beforeExitFired = false;
      return step;
    }
    var keepAlive = (stdinActive && !stdinEnded) ||
      immediates.some(function (r) { return r.refd && !r.cleared; }) ||
      Object.keys(watchedSignals).some(function (name) {
        return processObj.listenerCount(name) > 0;
      });
    if (keepAlive) {
      sleepMs(5);
      return 1;
    }
    if (!beforeExitFired &&
        processObj.listenerCount("beforeExit")) {
      beforeExitFired = true;
      try { processObj.emit("beforeExit", exitCodeValue || 0); }
      catch (e) { pendingUncaught.push(e); }
      return 1;
    }
    emitProcessExit(exitCodeValue || 0);
    return 0;
  };

  // ---- entry points for cli.tok + globals ----
  function runMainCjs(filename) {
    var resolved = pathModule.resolve(filename);
    var mod = new Module(resolved, null);
    mod.id = ".";
    mainModule = mod;
    moduleCache[resolved] = mod;
    try {
      var code = readTextFileInternal(resolved);
      if (code === null) throw moduleNotFound(resolved, null);
      if (code.startsWith("#!")) {
        var newline = code.indexOf("\n");
        code = newline >= 0 ? code.slice(newline) : "";
      }
      var wrapper = indirectEval(Module.wrap(code));
      var requireFn = makeRequire(pathModule.dirname(resolved), mod);
      if (legacyClearFn) legacyClearFn();
      wrapper.call(mod.exports, mod.exports, requireFn, mod,
        resolved, pathModule.dirname(resolved));
      mod.loaded = true;
    } catch (e) {
      if (nodeUncaughtHook && nodeUncaughtHook(e)) return 0;
      throw e;
    }
    return 0;
  }
  function runEvalCode(code) {
    var mod = new Module("[eval]", null);
    mod.filename = "[eval]";
    mod.paths = nodeModulePaths(processObj.cwd());
    mainModule = mod;
    try {
      var wrapper = indirectEval(Module.wrap(String(code)));
      var requireFn = makeRequire(processObj.cwd(), mod);
      if (legacyClearFn) legacyClearFn();
      wrapper.call(mod.exports, mod.exports, requireFn, mod,
        "[eval]", processObj.cwd());
      mod.loaded = true;
    } catch (e) {
      if (nodeUncaughtHook && nodeUncaughtHook(e)) return 0;
      throw e;
    }
    return 0;
  }
  defGlobal("process", processObj, true);
  defGlobal("Buffer", Buffer, true);
  defGlobal("setImmediate", setImmediateFn, true);
  defGlobal("clearImmediate", clearImmediateFn, true);
  defGlobal("global", globalThis, true);
  var nodeHostEntries = {
    __tokNodeBuiltin: function (name) { return nodeBuiltins[name]; },
    __tokNodeRequireFile: function (filename) {
      return loadModuleFile(filename, null);
    },
    __tokResolveEsm: resolveEsmForCli,
    __tokBuiltinList: function () {
      var names = [];
      builtinNames.forEach(function (name) {
        names.push(name);
        names.push("node:" + name);
      });
      return names.join(",");
    },
    __tokBuiltinSource: function (spec) {
      var name = spec.startsWith("node:") ? spec.slice(5) : spec;
      return builtinModuleSource(name);
    },
    __tokFileUrl: function (path) {
      return pathToFileURL(path).href;
    },
    __tokEvalReferrer: function () {
      return pathToFileURL(pathModule.join(processObj.cwd(),
        "[eval]")).href;
    },
    __tokRunMainCjs: runMainCjs,
    __tokRunEval: runEvalCode,
    __tokEmitExit: function (code) {
      emitProcessExit(code === undefined ? (exitCodeValue || 0) : code);
      return 0;
    }
  };
  Object.keys(nodeHostEntries).forEach(function (name) {
    Object.defineProperty(globalThis, name, {
      value: nodeHostEntries[name], writable: false,
      configurable: false, enumerable: false
    });
  });


  // ---- Node/Bun/Deno parity rounds 225-249 (Erin) ----
  // 225: Buffer Uint (not UInt) + BigUint aliases, Bun endianless.
  [["readUint8","readUInt8"],["writeUint8","writeUInt8"],
   ["readUint16LE","readUInt16LE"],["readUint16BE","readUInt16BE"],
   ["writeUint16LE","writeUInt16LE"],["writeUint16BE","writeUInt16BE"],
   ["readUint32LE","readUInt32LE"],["readUint32BE","readUInt32BE"],
   ["writeUint32LE","writeUInt32LE"],["writeUint32BE","writeUInt32BE"],
   ["readUintLE","readUIntLE"],["readUintBE","readUIntBE"],
   ["writeUintLE","writeUIntLE"],["writeUintBE","writeUIntBE"],
   ["readBigUint64LE","readBigUInt64LE"],
   ["readBigUint64BE","readBigUInt64BE"],
   ["writeBigUint64LE","writeBigUInt64LE"],
   ["writeBigUint64BE","writeBigUInt64BE"],
   ["readInt16","readInt16LE"],["readInt32","readInt32LE"],
   ["readFloat","readFloatLE"],["readDouble","readDoubleLE"],
   ["writeFloat","writeFloatLE"],["writeDouble","writeDoubleLE"],
   ["writeUint16","writeUInt16LE"],["writeUInt16","writeUInt16LE"],
   ["writeUint32","writeUInt32LE"],["writeUInt32","writeUInt32LE"],
   ["readBigInt64","readBigInt64LE"],
   ["readBigUInt64","readBigUInt64LE"]]
  .forEach(function (pair) {
    defMethod(bufferProto, pair[0], bufferProto[pair[1]]);
  });
  // 226: Buffer encoding slice/write family.
  ["ascii","base64","base64url","hex","latin1","ucs2","utf8",
   "utf16le"].forEach(function (enc) {
    defMethod(bufferProto, enc + "Slice", function (start, end) {
      return this.toString(enc, start, end);
    });
    defMethod(bufferProto, enc + "Write",
      function (string, offset, length) {
        return this.write(String(string), offset, length, enc);
      });
  });
  // 227: Buffer inspect/offset/parent/toLocaleString + statics.
  defMethod(bufferProto, "inspect", function () {
    return inspectHook(this);
  });
  defGetter(bufferProto, "offset", function () {
    return this.byteOffset;
  });
  defGetter(bufferProto, "parent", function () {
    return this.buffer;
  });
  defMethod(bufferProto, "toLocaleString", function () {
    return this.toString();
  });
  Buffer.copyBytesFrom = function (view, offset, length) {
    var bytes = toBytes(view, "Buffer.copyBytesFrom");
    offset = offset === undefined ? 0
      : clampIndex(toIntegerOrInfinity(offset), bytes.length);
    var end = length === undefined ? bytes.length
      : Math.min(bytes.length, offset + toIntegerOrInfinity(length));
    return makeBuffer(bytes.slice(offset, Math.max(offset, end)));
  };
  Buffer.of = function () {
    return makeBuffer([].slice.call(arguments));
  };
  bufferModule.copyBytesFrom = Buffer.copyBytesFrom;
  bufferModule.of = Buffer.of;

  // 228: legacy initMessageEvent / initCustomEvent.
  defMethod(messageEvent.proto, "initMessageEvent",
    function (type, bubbles, cancelable, data, origin,
              lastEventId, source, ports) {
      var b = brand(eventBrand, this,
        "MessageEvent.prototype.initMessageEvent");
      if (b.dispatching) return;
      this.initEvent(type, bubbles, cancelable);
      var m = brand(messageEvent.brand, this,
        "MessageEvent.prototype.initMessageEvent");
      m.data = data === undefined ? null : data;
      m.origin = origin === undefined ? "" : String(origin);
      m.lastEventId = lastEventId === undefined ? ""
        : String(lastEventId);
      m.source = source === undefined ? null : source;
      m.ports = ports ? ports.slice() : [];
    });
  defMethod(customEvent.proto, "initCustomEvent",
    function (type, bubbles, cancelable, detail) {
      var b = brand(eventBrand, this,
        "CustomEvent.prototype.initCustomEvent");
      if (b.dispatching) return;
      this.initEvent(type, bubbles, cancelable);
      brand(customEvent.brand, this,
        "CustomEvent.prototype.initCustomEvent").detail =
        detail === undefined ? null : detail;
    });

  // 229: PerformanceMark/Measure/ResourceTiming own toJSON+fields.
  [performanceMarkProto, performanceMeasureProto].forEach(
    function (proto) {
      defMethod(proto, "toJSON", function () {
        var b = perfEntryBrand.get(this);
        if (!b) throw new TypeError(
          "PerformanceEntry: illegal invocation");
        return { name: b.name, entryType: b.entryType,
                 startTime: b.startTime, duration: b.duration,
                 detail: b.detail === undefined ? null : b.detail };
      });
    });
  ["name","entryType","startTime","duration",
   "contentEncoding","contentType","deliveryType",
   "finalResponseHeadersStart","firstInterimResponseStart",
   "renderBlockingStatus"].forEach(function (prop) {
    defGetter(perfResourceTimingProto, prop, function () {
      var b = perfEntryBrand.get(this);
      if (!b) throw new TypeError(
        "PerformanceResourceTiming: illegal invocation");
      if (b[prop] !== undefined) return b[prop];
      return (prop === "contentEncoding" || prop === "contentType" ||
              prop === "deliveryType" ||
              prop === "renderBlockingStatus") ? "" : 0;
    });
  });
  defMethod(perfResourceTimingProto, "toJSON", function () {
    var b = perfEntryBrand.get(this);
    if (!b) throw new TypeError(
      "PerformanceResourceTiming: illegal invocation");
    var out = {};
    ["name","entryType","startTime","duration","initiatorType",
     "nextHopProtocol","workerStart","redirectStart","redirectEnd",
     "fetchStart","domainLookupStart","domainLookupEnd",
     "connectStart","connectEnd","secureConnectionStart",
     "requestStart","responseStart","responseEnd","transferSize",
     "encodedBodySize","decodedBodySize","responseStatus",
     "contentEncoding","contentType","deliveryType",
     "finalResponseHeadersStart","firstInterimResponseStart",
     "renderBlockingStatus"].forEach(function (k) {
       out[k] = b[k] !== undefined ? b[k]
         : (typeof this[k] === "string" ? "" : 0);
     }, this);
    return out;
  });

  // 230: performance.nodeTiming / timerify / markResourceTiming.
  defGetter(performanceProto, "nodeTiming", function () {
    brand(performanceBrand, this, "Performance.prototype.nodeTiming");
    var entry = Object.create(performanceEntryProto);
    perfEntryBrand.set(entry, {
      name: "node", entryType: "node", startTime: 0,
      duration: perfNow(), nodeStart: 0, v8Start: 0,
      bootstrapComplete: 0, environment: 0, loopStart: -1,
      loopExit: -1, idleTime: 0
    });
    ["nodeStart","v8Start","bootstrapComplete","environment",
     "loopStart","loopExit","idleTime"].forEach(function (k) {
       Object.defineProperty(entry, k, {
         value: perfEntryBrand.get(entry)[k], enumerable: true
       });
     });
    return entry;
  });
  defMethod(performanceProto, "timerify", function (fn, options) {
    brand(performanceBrand, this, "Performance.prototype.timerify");
    if (typeof fn !== "function")
      throw invalidArgType("fn", "function", fn);
    var name = options && options.name ? String(options.name)
      : (fn.name || "anonymous");
    return function () {
      var start = perfNow();
      try { return fn.apply(this, arguments); }
      finally {
        var entry = Object.create(performanceMeasureProto);
        perfEntryBrand.set(entry, {
          name: name, entryType: "measure", startTime: start,
          duration: perfNow() - start, detail: null
        });
        perfNotify(entry);
      }
    };
  });
  defMethod(performanceProto, "markResourceTiming",
    function (timingInfo, requestedUrl, initiatorType,
              global, cacheMode, bodyInfo, responseStatus) {
      brand(performanceBrand, this,
        "Performance.prototype.markResourceTiming");
      var entry = Object.create(perfResourceTimingProto);
      perfEntryBrand.set(entry, {
        name: String(requestedUrl || ""), entryType: "resource",
        startTime: 0, duration: 0,
        initiatorType: String(initiatorType || ""),
        responseStatus: Number(responseStatus) || 0
      });
      perfEntries.push(entry);
      perfNotify(entry);
      return entry;
    });

  // 231: TextEncoder/DecoderStream own readable/writable.
  [textEncoderStreamProto, textDecoderStreamProto].forEach(
    function (proto) {
      ["readable","writable"].forEach(function (prop) {
        var desc = Object.getOwnPropertyDescriptor(
          transformProto, prop);
        if (desc && desc.get) defGetter(proto, prop, desc.get);
      });
    });

  // 232: SubtleCrypto.supports + KEM shape (honest reject).
  SubtleCrypto.supports = function (operation, algorithm) {
    var ops = ["digest","sign","verify","encrypt","decrypt",
      "generateKey","deriveKey","deriveBits","importKey",
      "exportKey","wrapKey","unwrapKey"];
    if (ops.indexOf(String(operation)) < 0) return false;
    var name = typeof algorithm === "string" ? algorithm
      : algorithm && algorithm.name;
    if (!name) return false;
    return ["SHA-1","SHA-256","SHA-384","SHA-512","AES-GCM",
      "AES-CBC","AES-CTR","AES-KW","HMAC","HKDF","PBKDF2",
      "ECDSA","ECDH","RSA-OAEP","RSASSA-PKCS1-v1_5","RSA-PSS",
      "Ed25519","X25519"].indexOf(String(name)) >= 0;
  };
  ["encapsulateBits","encapsulateKey","decapsulateBits",
   "decapsulateKey","getPublicKey"].forEach(function (name) {
     defMethod(subtleProto, name, function () {
       brand(subtleBrand, this, "SubtleCrypto.prototype." + name);
       return Promise.reject(new TypeError(
         name + ": key algorithm is not supported in tok-js"));
     });
   });

  // 233: Request.attribute (Node legacy, undefined).
  Object.defineProperty(requestProto, "attribute", {
    value: undefined, writable: false, enumerable: true,
    configurable: false
  });

  // 234: Map/WeakMap getOrInsert (Bun / TC39 upsert).
  [Map, WeakMap].forEach(function (Ctor) {
    defMethod(Ctor.prototype, "getOrInsert",
      function (key, value) {
        if (!this.has(key)) this.set(key, value);
        return this.get(key);
      });
    defMethod(Ctor.prototype, "getOrInsertComputed",
      function (key, callback) {
        if (!this.has(key)) {
          if (typeof callback !== "function")
            throw new TypeError("callback is not a function");
          this.set(key, callback(key));
        }
        return this.get(key);
      });
  });

  // 235: Iterator chunks/windows/includes/join + concat/zip.
  function iterSizeArg(v, name) {
    var n = toIntegerOrInfinity(v);
    if (n <= 0) throw new RangeError(name + " size must be > 0");
    return n;
  }
  defMethod(iteratorProto, "chunks", function (size) {
    size = iterSizeArg(size, "chunks");
    var it = this;
    return wrapIterator(function () {
      var chunk = [];
      while (chunk.length < size) {
        var r = it.next();
        if (r.done) break;
        chunk.push(r.value);
      }
      return chunk.length ? { value: chunk, done: false }
        : { value: undefined, done: true };
    });
  });
  defMethod(iteratorProto, "windows", function (size) {
    size = iterSizeArg(size, "windows");
    var it = this, buf = [], started = false;
    return wrapIterator(function () {
      while (buf.length < size) {
        var r = it.next();
        if (r.done) return { value: undefined, done: true };
        buf.push(r.value);
      }
      var out = buf.slice();
      buf.shift();
      return { value: out, done: false };
    });
  });
  defMethod(iteratorProto, "includes", function (value) {
    var r;
    while (!(r = this.next()).done)
      if (r.value === value ||
          (r.value !== r.value && value !== value)) return true;
    return false;
  });
  defMethod(iteratorProto, "join", function (separator) {
    var sep = separator === undefined ? "," : String(separator);
    var parts = [], r;
    while (!(r = this.next()).done)
      parts.push(r.value === null || r.value === undefined
        ? "" : String(r.value));
    return parts.join(sep);
  });
  defMethod(Iterator, "concat", function () {
    var sources = [].slice.call(arguments);
    var idx = 0, current = null;
    return wrapIterator(function () {
      while (true) {
        if (!current) {
          if (idx >= sources.length)
            return { value: undefined, done: true };
          current = Iterator.from(sources[idx++]);
        }
        var r = current.next();
        if (!r.done) return r;
        current = null;
      }
    });
  });
  function zipIterators(sources, keys) {
    var its = sources.map(function (s) { return Iterator.from(s); });
    return wrapIterator(function () {
      var values = [], anyDone = false;
      its.forEach(function (it) {
        var r = it.next();
        if (r.done) anyDone = true;
        values.push(r.value);
      });
      if (anyDone) return { value: undefined, done: true };
      if (keys) {
        var obj = {};
        keys.forEach(function (k, i) { obj[k] = values[i]; });
        return { value: obj, done: false };
      }
      return { value: values, done: false };
    });
  }
  defMethod(Iterator, "zip", function (sources) {
    return zipIterators(Array.from(sources), null);
  });
  defMethod(Iterator, "zipKeyed", function (sources) {
    var keys = Object.keys(sources);
    return zipIterators(keys.map(function (k) {
      return sources[k];
    }), keys);
  });

  // 236: Headers/URLSearchParams/FormData Bun extensions.
  defGetter(headersProto, "count", function () {
    return brand(headersBrand, this, "Headers.prototype.count")
      .list.length;
  });
  defMethod(headersProto, "getAll", function (name) {
    name = String(name).toLowerCase();
    if (name !== "set-cookie")
      throw new TypeError('Only "set-cookie" is supported.');
    return brand(headersBrand, this, "Headers.prototype.getAll")
      .list.filter(function (p) { return p[0] === name; })
      .map(function (p) { return p[1]; });
  });
  defMethod(headersProto, "toJSON", function () {
    var out = {};
    brand(headersBrand, this, "Headers.prototype.toJSON")
      .list.forEach(function (p) { out[p[0]] = p[1]; });
    return out;
  });
  defGetter(uspProto, "length", function () {
    return uspList(this, "URLSearchParams.prototype.length").length;
  });
  defMethod(uspProto, "toJSON", function () {
    var out = {};
    uspList(this, "URLSearchParams.prototype.toJSON")
      .forEach(function (p) { out[p[0]] = p[1]; });
    return out;
  });
  defGetter(formDataProto, "length", function () {
    return brand(formDataBrand, this, "FormData.prototype.length")
      .list.length;
  });
  defMethod(formDataProto, "toJSON", function () {
    var out = {};
    brand(formDataBrand, this, "FormData.prototype.toJSON")
      .list.forEach(function (p) { out[p[0]] = p[1]; });
    return out;
  });
  FormData.from = function (input) {
    var fd = new FormData();
    if (input && typeof input === "object") {
      if (formDataBrand.has(input)) {
        formDataBrand.get(input).list.forEach(function (p) {
          fd.append(p[0], p[1]);
        });
      } else if (typeof input[Symbol.iterator] === "function") {
        for (var pair of input) fd.append(pair[0], pair[1]);
      } else {
        Object.keys(input).forEach(function (k) {
          fd.append(k, input[k]);
        });
      }
    }
    return fd;
  };

  // 237: ReadableStream text/json/bytes/blob, reader readMany,
  // Request/Response textStream.
  function collectReadable(stream) {
    var reader = stream.getReader();
    var chunks = [];
    function step() {
      return reader.read().then(function (r) {
        if (r.done) return chunks;
        chunks.push(r.value);
        return step();
      });
    }
    return step().then(function () {
      var bytes = [];
      chunks.forEach(function (c) {
        if (typeof c === "string") bytes = bytes.concat(utf8Encode(c));
        else bytes = bytes.concat(toBytes(c, "stream chunk"));
      });
      return bytes;
    });
  }
  defMethod(readableProto, "bytes", function () {
    return collectReadable(this).then(function (bytes) {
      return new Uint8ArrayCtor(bytes);
    });
  });
  defMethod(readableProto, "text", function () {
    return collectReadable(this).then(function (bytes) {
      return utf8Decode(bytes, false, false, false).text;
    });
  });
  defMethod(readableProto, "json", function () {
    return this.text().then(function (t) { return JSON.parse(t); });
  });
  defMethod(readableProto, "blob", function () {
    return collectReadable(this).then(function (bytes) {
      return new Blob([bufferFromBytes(bytes)]);
    });
  });
  defMethod(readableReaderProto, "readMany", function () {
    var self = this;
    return this.read().then(function (r) {
      return r.done ? [] : [r];
    });
  });
  [requestProto, responseProto].forEach(function (proto) {
    defMethod(proto, "textStream", function () {
      var body = this.body;
      if (!body) return new ReadableStream({
        start: function (c) { c.close(); }
      });
      return body.pipeThrough(new TextDecoderStream());
    });
  });

  // 238: Event proto constants, fetch.preconnect, timingSafeEqual.
  [["NONE",0],["CAPTURING_PHASE",1],["AT_TARGET",2],
   ["BUBBLING_PHASE",3]].forEach(function (pair) {
     Object.defineProperty(eventProto, pair[0], {
       value: pair[1], writable: false, enumerable: true,
       configurable: false
     });
   });
  fetchFn.preconnect = function () {};
  defMethod(cryptoProto, "timingSafeEqual", function (a, b) {
    var ba = toBytes(a, "timingSafeEqual");
    var bb = toBytes(b, "timingSafeEqual");
    if (ba.length !== bb.length)
      throw new RangeError(
        "Input buffers must have the same byte length");
    var diff = 0;
    for (var i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
    return diff === 0;
  });
  // DataView.BYTES_PER_ELEMENT (Bun), Error.appendStackTrace.
  try {
    Object.defineProperty(DataView, "BYTES_PER_ELEMENT",
      { value: 1, writable: false, enumerable: false,
        configurable: false });
  } catch (e) {}
  Object.defineProperty(Error, "appendStackTrace", {
    value: function (error, frame) {
      if (error && typeof error.stack === "string")
        error.stack += "\n    at " + String(frame);
    }, writable: true, enumerable: false, configurable: true
  });

  // 247-249: missing builtin modules.
  // Internal aliases point at the real public modules.
  nodeBuiltins._http_agent = { Agent: httpModule.Agent,
    globalAgent: httpModule.globalAgent };
  nodeBuiltins._http_client = { ClientRequest: httpModule.ClientRequest,
    request: httpModule.request, get: httpModule.get };
  nodeBuiltins._http_common = { methods: httpModule.METHODS,
    STATUS_CODES: httpModule.STATUS_CODES };
  nodeBuiltins._http_incoming = {
    IncomingMessage: httpModule.IncomingMessage };
  nodeBuiltins._http_outgoing = {
    OutgoingMessage: httpModule.OutgoingMessage };
  nodeBuiltins._http_server = { Server: httpModule.Server,
    ServerResponse: httpModule.ServerResponse,
    createServer: httpModule.createServer };
  nodeBuiltins._stream_duplex = { Duplex: Duplex };
  nodeBuiltins._stream_passthrough = { PassThrough: PassThrough };
  nodeBuiltins._stream_readable = { Readable: Readable,
    ReadableState: function () {}, from: Readable.from,
    fromWeb: Readable.fromWeb, toWeb: Readable.toWeb,
    wrap: function (s) { return s; }, _fromList: function () {} };
  nodeBuiltins._stream_transform = { Transform: Transform };
  nodeBuiltins._stream_wrap = { StreamWrap: function () {
    throw notImplemented("_stream_wrap.StreamWrap"); } };
  nodeBuiltins._stream_writable = { Writable: Writable,
    WritableState: function () {} };
  nodeBuiltins._tls_common = { DEFAULT_CIPHERS: "",
    DEFAULT_MIN_VERSION: "TLSv1.2", DEFAULT_MAX_VERSION: "TLSv1.3" };
  nodeBuiltins._tls_wrap = { TLSSocket: function () {
    throw notImplemented("_tls_wrap.TLSSocket"); },
    connect: tlsModule.connect, createServer: tlsModule.createServer };
  // inspector/promises
  function InspectorSession() {}
  defMethod(InspectorSession.prototype, "post", function () {
    return Promise.reject(notImplemented("inspector Session.post"));
  });
  defMethod(InspectorSession.prototype, "connect", function () {
    throw notImplemented("inspector Session.connect");
  });
  defMethod(InspectorSession.prototype, "disconnect", function () {});
  nodeBuiltins["inspector/promises"] = {
    open: function () { throw notImplemented("inspector.open"); },
    close: function () {}, url: function () { return undefined; },
    waitForDebugger: function () {
      throw notImplemented("inspector.waitForDebugger"); },
    console: consoleObj, Session: InspectorSession,
    Network: {}, NetworkResources: {}, DOMStorage: {}
  };
  inspectorModule.Session = InspectorSession;
  // node:test/reporters: each is a reporter factory; ours
  // returns an async-iterable-ish transform that passes
  // through TAP-ish lines (honest subset).
  function makeReporter(name) {
    return function (source) {
      var lines = [];
      return (async function* () {
        if (source && typeof source[Symbol.asyncIterator] ===
            "function") {
          for await (var event of source) {
            if (event && event.type === "test:pass")
              yield name === "tap"
                ? "ok " + (event.data && event.data.name) + "\n"
                : "pass " + (event.data && event.data.name) + "\n";
            else if (event && event.type === "test:fail")
              yield name === "tap"
                ? "not ok " + (event.data && event.data.name) + "\n"
                : "fail " + (event.data && event.data.name) + "\n";
          }
        }
      })();
    };
  }
  nodeBuiltins["test/reporters"] = {
    dot: makeReporter("dot"), junit: makeReporter("junit"),
    spec: makeReporter("spec"), tap: makeReporter("tap"),
    lcov: makeReporter("lcov")
  };
  // node:sea (not a single-executable app: honest answers)
  nodeBuiltins.sea = {
    isSea: function () { return false; },
    getAsset: function (key) {
      throw new Error("getAsset: not a single executable application");
    },
    getRawAsset: function (key) {
      throw new Error("getRawAsset: not a single executable application");
    },
    getAssetAsBlob: function (key) {
      throw new Error("getAssetAsBlob: not a single executable application");
    },
    getAssetKeys: function () { return []; }
  };
  // node:sqlite subset: DatabaseSync with in-memory tables;
  // a file path persists as JSON (NOT the SQLite file format,
  // documented). SQL subset: CREATE/DROP TABLE, INSERT,
  // SELECT with WHERE col = value / ORDER BY / LIMIT,
  // UPDATE, DELETE. Parameters: ? positional.
  function sqliteParseValue(token, params, state) {
    token = token.trim();
    if (token === "?") return params[state.i++];
    if (/^'.*'$/.test(token))
      return token.slice(1, -1).replace(/''/g, "'");
    if (/^-?\d+$/.test(token)) return parseInt(token, 10);
    if (/^-?\d*\.\d+$/.test(token)) return parseFloat(token);
    if (/^null$/i.test(token)) return null;
    if (/^true$/i.test(token)) return 1;
    if (/^false$/i.test(token)) return 0;
    return token;
  }
  function sqliteSplitList(text) {
    var out = [], depth = 0, cur = "", inStr = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inStr) {
        cur += ch;
        if (ch === "'") inStr = false;
      } else if (ch === "'") { inStr = true; cur += ch; }
      else if (ch === "(") { depth++; cur += ch; }
      else if (ch === ")") { depth--; cur += ch; }
      else if (ch === "," && depth === 0) {
        out.push(cur); cur = "";
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }
  function DatabaseSync(path, options) {
    requireNew(this, DatabaseSync, "DatabaseSync");
    this._path = path === undefined ? ":memory:" : String(path);
    this._tables = {};
    this._open = true;
    if (this._path !== ":memory:") {
      var text = readTextFileInternal(this._path);
      if (text) {
        try { this._tables = JSON.parse(text); } catch (e) {
          throw new Error("node:sqlite: " + this._path +
            " is not a tok-js sqlite-subset database " +
            "(real SQLite files are not supported)");
        }
      }
    }
  }
  DatabaseSync.prototype._save = function () {
    if (this._path === ":memory:") return;
    fsModule.writeFileSync(this._path, JSON.stringify(this._tables));
  };
  DatabaseSync.prototype._table = function (name) {
    var t = this._tables[name];
    if (!t) throw new Error("no such table: " + name);
    return t;
  };
  DatabaseSync.prototype._run = function (sql, params) {
    if (!this._open) throw new Error("database is not open");
    sql = String(sql).trim().replace(/;$/, "");
    var state = { i: 0 };
    var m;
    if ((m = /^create table (?:if not exists )?(\w+)\s*\((.*)\)$/i
        .exec(sql))) {
      if (!this._tables[m[1]]) {
        var cols = sqliteSplitList(m[2]).map(function (def) {
          return def.trim().split(/\s+/)[0].replace(/["`[\]]/g, "");
        }).filter(function (c) {
          return !/^(primary|unique|check|foreign|constraint)$/i
            .test(c);
        });
        this._tables[m[1]] = { columns: cols, rows: [],
                               nextRowid: 1 };
        this._save();
      }
      return { changes: 0, lastInsertRowid: 0, rows: [] };
    }
    if ((m = /^drop table (?:if exists )?(\w+)$/i.exec(sql))) {
      delete this._tables[m[1]];
      this._save();
      return { changes: 0, lastInsertRowid: 0, rows: [] };
    }
    if ((m = /^insert into (\w+)\s*(?:\(([^)]*)\))?\s*values\s*\((.*)\)$/i
        .exec(sql))) {
      var table = this._table(m[1]);
      var cols2 = m[2] ? sqliteSplitList(m[2]).map(function (c) {
        return c.trim();
      }) : table.columns;
      var values = sqliteSplitList(m[3]).map(function (tok) {
        return sqliteParseValue(tok, params, state);
      });
      var row = {};
      table.columns.forEach(function (c) { row[c] = null; });
      cols2.forEach(function (c, i) { row[c] = values[i]; });
      row._rowid = table.nextRowid++;
      table.rows.push(row);
      this._save();
      return { changes: 1, lastInsertRowid: row._rowid, rows: [] };
    }
    if ((m = /^select (.+?) from (\w+)(?:\s+where\s+(\w+)\s*=\s*(\?|'[^']*'|-?[\d.]+))?(?:\s+order by\s+(\w+)(\s+desc)?)?(?:\s+limit\s+(\d+))?$/i
        .exec(sql))) {
      var t2 = this._table(m[2]);
      var rows = t2.rows.slice();
      if (m[3]) {
        var want = sqliteParseValue(m[4], params, state);
        rows = rows.filter(function (r) { return r[m[3]] === want; });
      }
      if (m[5]) {
        var key = m[5], desc = !!m[6];
        rows.sort(function (a, b) {
          return (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) *
            (desc ? -1 : 1);
        });
      }
      if (m[7]) rows = rows.slice(0, parseInt(m[7], 10));
      var selectCols = m[1].trim() === "*"
        ? t2.columns : sqliteSplitList(m[1]).map(function (c) {
            return c.trim().split(/\s+(?:as\s+)?/i).pop();
          });
      var srcCols = m[1].trim() === "*"
        ? t2.columns : sqliteSplitList(m[1]).map(function (c) {
            return c.trim().split(/\s+/)[0];
          });
      return { changes: 0, lastInsertRowid: 0,
        columns: selectCols,
        rows: rows.map(function (r) {
          var out = {};
          selectCols.forEach(function (c, i) {
            out[c] = r[srcCols[i]];
          });
          return out;
        }) };
    }
    if ((m = /^update (\w+) set (.+?)(?:\s+where\s+(\w+)\s*=\s*(\?|'[^']*'|-?[\d.]+))?$/i
        .exec(sql))) {
      var t3 = this._table(m[1]);
      var sets = sqliteSplitList(m[2]).map(function (part) {
        var kv = part.split("=");
        return [kv[0].trim(),
                sqliteParseValue(kv.slice(1).join("="), params, state)];
      });
      var want3 = m[3] ? sqliteParseValue(m[4], params, state)
        : undefined;
      var changes = 0;
      t3.rows.forEach(function (r) {
        if (!m[3] || r[m[3]] === want3) {
          sets.forEach(function (kv) { r[kv[0]] = kv[1]; });
          changes++;
        }
      });
      this._save();
      return { changes: changes, lastInsertRowid: 0, rows: [] };
    }
    if ((m = /^delete from (\w+)(?:\s+where\s+(\w+)\s*=\s*(\?|'[^']*'|-?[\d.]+))?$/i
        .exec(sql))) {
      var t4 = this._table(m[1]);
      var want4 = m[2] ? sqliteParseValue(m[3], params, state)
        : undefined;
      var before = t4.rows.length;
      t4.rows = m[2] ? t4.rows.filter(function (r) {
        return r[m[2]] !== want4;
      }) : [];
      this._save();
      return { changes: before - t4.rows.length,
               lastInsertRowid: 0, rows: [] };
    }
    if (/^(begin|commit|rollback|pragma|vacuum)/i.test(sql))
      return { changes: 0, lastInsertRowid: 0, rows: [] };
    throw new Error("node:sqlite subset: unsupported SQL: " + sql);
  };
  function SqliteStatement(db, sql) {
    this._db = db; this._sql = sql; this._returnArrays = false;
  }
  SqliteStatement.prototype._exec = function (params) {
    return this._db._run(this._sql, params);
  };
  SqliteStatement.prototype.run = function () {
    var r = this._exec([].slice.call(arguments));
    return { changes: r.changes,
             lastInsertRowid: r.lastInsertRowid };
  };
  SqliteStatement.prototype.all = function () {
    var r = this._exec([].slice.call(arguments));
    if (!this._returnArrays) return r.rows;
    return r.rows.map(function (row) {
      return r.columns.map(function (c) { return row[c]; });
    });
  };
  SqliteStatement.prototype.get = function () {
    return this.all.apply(this, arguments)[0];
  };
  SqliteStatement.prototype.iterate = function () {
    var rows = this.all.apply(this, arguments), i = 0;
    return iteratorOf(function () {
      return i < rows.length
        ? { value: rows[i++], done: false }
        : { value: undefined, done: true };
    });
  };
  SqliteStatement.prototype.columns = function () {
    var r = this._db._run(
      /^select/i.test(this._sql.trim()) ? this._sql
        : "select * from sqlite_master", []);
    return (r.columns || []).map(function (name) {
      return { name: name, column: name, table: null,
               database: "main", type: null };
    });
  };
  SqliteStatement.prototype.setReturnArrays = function (v) {
    this._returnArrays = !!v;
  };
  SqliteStatement.prototype.setReadBigInts = function () {};
  SqliteStatement.prototype.setAllowBareNamedParameters =
    function () {};
  SqliteStatement.prototype.setAllowUnknownNamedParameters =
    function () {};
  SqliteStatement.prototype.close = function () {};
  DatabaseSync.prototype.prepare = function (sql) {
    return new SqliteStatement(this, String(sql));
  };
  DatabaseSync.prototype.exec = function (sql) {
    String(sql).split(";").forEach(function (part) {
      if (part.trim()) this._run(part, []);
    }, this);
  };
  DatabaseSync.prototype.close = function () { this._open = false; };
  DatabaseSync.prototype.open = function () { this._open = true; };
  DatabaseSync.prototype.function = function () {
    throw notImplemented("node:sqlite DatabaseSync.function");
  };
  DatabaseSync.prototype.aggregate = function () {
    throw notImplemented("node:sqlite DatabaseSync.aggregate");
  };
  DatabaseSync.prototype.createTagStore = function () {
    throw notImplemented("node:sqlite createTagStore");
  };
  DatabaseSync.prototype.createSession = function () {
    throw notImplemented("node:sqlite createSession");
  };
  DatabaseSync.prototype.applyChangeset = function () {
    throw notImplemented("node:sqlite applyChangeset");
  };
  DatabaseSync.prototype.enableLoadExtension = function () {
    throw notImplemented("node:sqlite enableLoadExtension");
  };
  DatabaseSync.prototype.loadExtension = function () {
    throw notImplemented("node:sqlite loadExtension");
  };
  DatabaseSync.prototype.enableDefensive = function () {};
  DatabaseSync.prototype.setAuthorizer = function () {};
  DatabaseSync.prototype.serialize = function () {
    return makeBuffer(stringToBytes(JSON.stringify(this._tables),
                                    "utf8"));
  };
  DatabaseSync.prototype.deserialize = function (buffer) {
    this._tables = JSON.parse(
      bytesToString(toBytes(buffer, "deserialize"), "utf8"));
  };
  Object.defineProperty(DatabaseSync.prototype, "location", {
    get: function () {
      return this._path === ":memory:" ? null : this._path;
    }, enumerable: true, configurable: true
  });
  nodeBuiltins.sqlite = { DatabaseSync: DatabaseSync,
    StatementSync: SqliteStatement, constants: {} };

  // Refresh builtin list to Node's exact names (node:-only
  // modules listed prefixed; plain "test" is not a builtin).
  function refreshBuiltinNames() {
    var names = Object.keys(nodeBuiltins).filter(function (n) {
      return ["test","sea","sqlite","test/reporters"].indexOf(n) < 0;
    });
    ["node:sea","node:sqlite","node:test",
     "node:test/reporters"].forEach(function (n) {
       if (names.indexOf(n) < 0) names.push(n);
     });
    names.sort();
    builtinNames.length = 0;
    names.forEach(function (n) { builtinNames.push(n); });
    Module.builtinModules = builtinNames.slice();
    moduleModule.builtinModules = builtinNames.slice();
    ModuleExport.builtinModules = builtinNames.slice();
  }
  refreshBuiltinNames();
