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
  function nodeError(errno, syscall, path, dest) {
    var code = ERRNO_NAMES[errno] || ("ERRNO" + errno);
    var msg = code + ": " + syscall;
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
      expected + ". Received " + (value === null ? "null" : typeof value));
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
    if (!list || !list.length) {
      if (type === "error") {
        var err = args[0];
        if (err instanceof Error) throw err;
        var wrapped = new Error("Unhandled error." +
          (err !== undefined ? " (" + inspect(err, 1) + ")" : ""));
        wrapped.context = err;
        throw wrapped;
      }
      return false;
    }
    var copy = list.slice();
    for (var i = 0; i < copy.length; i++)
      copy[i].apply(this, args);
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
    return Object.keys(eeEvents(this));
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
  Buffer.poolSize = 8192;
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
    throw invalidArgType("value",
      "string, Buffer, ArrayBuffer, Array, or Array-like Object", value);
  };
  function allocBuffer(size, fill, encoding) {
    size = toIntegerOrInfinity(size);
    if (size < 0 || size > 2147483647) {
      var err = new RangeError("The value of \"size\" is out of range. " +
        "It must be >= 0 and <= 2147483647. Received " + size);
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
      throw invalidArgType("list", "Array", list);
    var parts = list.map(function (item) {
      if (!Buffer.isBuffer(item) && !isTypedArray(item))
        throw invalidArgType("list", "Array of Buffer/Uint8Array", item);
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
    return stringToBytes(String(string),
      normalizeEncoding(encoding)).length;
  };
  Buffer.compare = function (a, b) {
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
    else throw invalidArgType("value", "string, number, or Buffer", value);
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
    if (this.length % 2) throw new RangeError("Buffer size must be a multiple of 16-bits");
    for (var i = 0; i < this.length; i += 2) {
      var t = this[i]; this[i] = this[i + 1]; this[i + 1] = t;
    }
    return this;
  });
  defMethod(bufferProto, "swap32", function () {
    if (this.length % 4) throw new RangeError("Buffer size must be a multiple of 32-bits");
    for (var i = 0; i < this.length; i += 4) {
      var a = this[i], b = this[i + 1];
      this[i] = this[i + 3]; this[i + 1] = this[i + 2];
      this[i + 2] = b; this[i + 3] = a;
    }
    return this;
  });
  defMethod(bufferProto, "swap64", function () {
    if (this.length % 8) throw new RangeError("Buffer size must be a multiple of 64-bits");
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
  function writeIntBytes(buf, value, offset, size, littleEndian) {
    value = Number(value);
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
        return writeIntBytes(this, value, checkOffset(this, offset, size), size, le);
      });
      defMethod(bufferProto, "writeInt" + bits + suffix, function (value, offset) {
        return writeIntBytes(this, value, checkOffset(this, offset, size), size, le);
      });
    });
  });
  ["LE", "BE"].forEach(function (endian) {
    var le = endian === "LE";
    defMethod(bufferProto, "readUInt" + endian, function (offset, byteLength) {
      return readIntBytes(this, checkOffset(this, offset, byteLength),
        byteLength, le, false);
    });
    defMethod(bufferProto, "readInt" + endian, function (offset, byteLength) {
      return readIntBytes(this, checkOffset(this, offset, byteLength),
        byteLength, le, true);
    });
    defMethod(bufferProto, "writeUInt" + endian, function (value, offset, byteLength) {
      return writeIntBytes(this, value,
        checkOffset(this, offset, byteLength), byteLength, le);
    });
    defMethod(bufferProto, "writeInt" + endian, function (value, offset, byteLength) {
      return writeIntBytes(this, value,
        checkOffset(this, offset, byteLength), byteLength, le);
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
  Buffer.prototype = bufferProto;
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
    if (chunk !== null) chunk = chunkToBuffer(chunk, encoding);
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
          stream.push(typeof value === "string" || isTypedArray(value)
            ? value : String(value));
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

  // ---- setImmediate / clearImmediate ----
  var immediates = [];
  var nextImmediateId = 1;
  var immediateBrand = new WeakMap();
  function Immediate() { throw new TypeError("Immediate is not constructable"); }
  var immediateProto = {};
  iface("Immediate", Immediate, immediateProto);
  ["ref", "unref", "hasRef"].forEach(function (name) {
    defMethod(immediateProto, name, function () {
      var rec = immediateBrand.get(this);
      if (!rec) throw new TypeError("Immediate.prototype." + name + ": illegal invocation");
      if (name === "ref") { rec.refd = true; return this; }
      if (name === "unref") { rec.refd = false; return this; }
      return rec.refd && !rec.cleared;
    });
  });
  defMethod(immediateProto, "valueOf", function () {
    var rec = immediateBrand.get(this);
    return rec ? rec.id : 0;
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
    // Microtask queue: runs before timers/immediates, but a
    // promise reaction queued earlier in the same task can run
    // first (Node drains nextTick first) -- documented partial.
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
      if (type.type) err.name = type.type;
      if (type.code) err.code = type.code;
    }
    if (code) err.code = code;
    if (processObj.listenerCount("warning"))
      processObj.emit("warning", err);
    else
      engineConsole.error("(tok-js:" + processObj.pid + ") " +
        err.name + ": " + err.message);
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
    if (typeof value === "string") return inspect(value, 1);
    if (options && typeof options === "object" &&
        options.depth !== undefined && options.depth !== null &&
        options.depth < 2) {
      // shallow: reuse inspect but cap via a depth offset
      return inspect(value, Math.max(0, 4 - options.depth));
    }
    return inspect(value, 0);
  }
  utilInspect.custom = Symbol.for("nodejs.util.inspect.custom");
  utilInspect.colors = {};
  utilInspect.styles = {};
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
    isProxy: function () { return false; },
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
      return formatArgs([].slice.call(arguments, 1));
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
    parseArgs: function () { throw notImplemented("util.parseArgs"); },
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
    if (Buffer.isBuffer(a) || Buffer.isBuffer(b))
      return Buffer.isBuffer(a) && Buffer.isBuffer(b) &&
        Buffer.compare(a, b) === 0;
    if (isTypedArray(a) || isTypedArray(b)) {
      if (!isTypedArray(a) || !isTypedArray(b) ||
          a.length !== b.length ||
          a[Symbol.toStringTag] !== b[Symbol.toStringTag]) return false;
      for (var i = 0; i < a.length; i++)
        if (!sameValue(a[i], b[i])) return false;
      return true;
    }
    if (a instanceof Date || b instanceof Date)
      return a instanceof Date && b instanceof Date &&
        sameValue(a.getTime(), b.getTime());
    if (a instanceof RegExp || b instanceof RegExp)
      return a instanceof RegExp && b instanceof RegExp &&
        a.source === b.source && a.flags === b.flags;
    if (a instanceof Map || b instanceof Map) {
      if (!(a instanceof Map) || !(b instanceof Map) ||
          a.size !== b.size) return false;
      var mapOk = true;
      a.forEach(function (value, key) {
        if (!b.has(key) || !deepStrictEqual(value, b.get(key)))
          mapOk = false;
      });
      return mapOk;
    }
    if (a instanceof Set || b instanceof Set) {
      if (!(a instanceof Set) || !(b instanceof Set) ||
          a.size !== b.size) return false;
      var setOk = true;
      a.forEach(function (value) { if (!b.has(value)) setOk = false; });
      return setOk;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var keysA = Object.keys(a), keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(function (key) {
      return Object.prototype.hasOwnProperty.call(b, key) &&
        deepStrictEqual(a[key], b[key]);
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
  function Stats(raw) {
    this.dev = raw.dev; this.ino = raw.ino; this.mode = raw.mode;
    this.nlink = raw.nlink; this.uid = raw.uid; this.gid = raw.gid;
    this.rdev = raw.rdev; this.size = raw.size;
    this.blksize = raw.blksize; this.blocks = raw.blocks;
    this.atimeMs = raw.atimeMs; this.mtimeMs = raw.mtimeMs;
    this.ctimeMs = raw.ctimeMs; this.birthtimeMs = raw.birthtimeMs;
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
  function fsStatSync(path, follow, syscall) {
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9020, follow ? 1 : 0,
      b64OfString(resolved), "");
    throwIfError(result, syscall, path);
    return new Stats(result);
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
    throwIfError(result, append ? "appendFile" : "writeFile", path);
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
    var resolved = resolveFsPath(path);
    var result = nodeHostJson(9021, 0, b64OfString(resolved), "");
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
      try { stat = fsStatSync(path, true, "stat"); }
      catch (e) {
        if (options && options.throwIfNoEntry === false &&
            e.code === "ENOENT") return undefined;
        throw e;
      }
      return stat;
    },
    lstatSync: function (path, options) {
      try { return fsStatSync(path, false, "lstat"); }
      catch (e) {
        if (options && options.throwIfNoEntry === false &&
            e.code === "ENOENT") return undefined;
        throw e;
      }
    },
    fstatSync: function (fd) {
      var result = nodeHostJson(9042, fd, "", "");
      throwIfError(result, "fstat");
      return new Stats(result);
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
    format: function (url) { return String(url); },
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
    domainToASCII: function (domain) { return String(domain); },
    domainToUnicode: function (domain) { return String(domain); },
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
  function AssertionError(options) {
    options = options || {};
    var err = new Error(options.message || "Assertion failed");
    err.name = "AssertionError";
    err.code = "ERR_ASSERTION";
    err.actual = options.actual;
    err.expected = options.expected;
    err.operator = options.operator;
    Object.setPrototypeOf(err, assertionErrorProto);
    return err;
  }
  var assertionErrorProto = Object.create(Error.prototype);
  iface("AssertionError", AssertionError, assertionErrorProto);
  function assertFail(actual, expected, message, operator) {
    throw new AssertionError({
      message: message || (inspect(actual, 1) + " " + operator + " " +
        inspect(expected, 1)),
      actual: actual, expected: expected, operator: operator
    });
  }
  function assertModule(value, message) {
    if (!value) assertFail(value, true, message, "==");
  }
  assertModule.ok = assertModule;
  assertModule.AssertionError = AssertionError;
  assertModule.fail = function (message) {
    throw new AssertionError({
      message: typeof message === "string" ? message : "Failed",
      operator: "fail"
    });
  };
  assertModule.equal = function (actual, expected, message) {
    if (actual != expected) assertFail(actual, expected, message, "==");
  };
  assertModule.notEqual = function (actual, expected, message) {
    if (actual == expected) assertFail(actual, expected, message, "!=");
  };
  assertModule.strictEqual = function (actual, expected, message) {
    if (!sameValue(actual, expected))
      assertFail(actual, expected, message, "strictEqual");
  };
  assertModule.notStrictEqual = function (actual, expected, message) {
    if (sameValue(actual, expected))
      assertFail(actual, expected, message, "notStrictEqual");
  };
  assertModule.deepEqual = function (actual, expected, message) {
    if (!deepStrictEqual(actual, expected))
      assertFail(actual, expected, message, "deepEqual");
  };
  assertModule.deepStrictEqual = function (actual, expected, message) {
    if (!deepStrictEqual(actual, expected))
      assertFail(actual, expected, message, "deepStrictEqual");
  };
  assertModule.notDeepEqual = function (actual, expected, message) {
    if (deepStrictEqual(actual, expected))
      assertFail(actual, expected, message, "notDeepEqual");
  };
  assertModule.notDeepStrictEqual = assertModule.notDeepEqual;
  assertModule.throws = function (fn, error, message) {
    var thrown = null;
    try { fn(); } catch (e) { thrown = e; }
    if (!thrown) assertFail(undefined, error, message || "Missing expected exception", "throws");
    if (error) {
      if (typeof error === "function" && !(thrown instanceof error))
        throw thrown;
      if (error instanceof RegExp && !error.test(thrown.message))
        throw thrown;
      if (typeof error === "object" && !(error instanceof RegExp)) {
        Object.keys(error).forEach(function (key) {
          if (!deepStrictEqual(thrown[key], error[key])) throw thrown;
        });
      }
    }
    return true;
  };
  assertModule.doesNotThrow = function (fn, error, message) {
    try { fn(); }
    catch (e) {
      assertFail(e, undefined, message || "Got unwanted exception", "doesNotThrow");
    }
  };
  assertModule.rejects = async function (fn, error, message) {
    var promise = typeof fn === "function" ? fn() : fn;
    var thrown = null;
    try { await promise; } catch (e) { thrown = e; }
    if (!thrown)
      assertFail(undefined, error, message || "Missing expected rejection", "rejects");
    if (typeof error === "function" && !(thrown instanceof error))
      throw thrown;
    if (error instanceof RegExp && !error.test(thrown.message))
      throw thrown;
  };
  assertModule.doesNotReject = async function (fn, message) {
    var promise = typeof fn === "function" ? fn() : fn;
    await promise;
  };
  assertModule.ifError = function (value) {
    if (value !== null && value !== undefined) throw value;
  };
  assertModule.match = function (string, regexp, message) {
    if (!regexp.test(string))
      assertFail(string, regexp, message, "match");
  };
  assertModule.doesNotMatch = function (string, regexp, message) {
    if (regexp.test(string))
      assertFail(string, regexp, message, "doesNotMatch");
  };
  assertModule.strict = assertModule;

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
        key = querystringModule.unescape(key);
        value = querystringModule.unescape(value);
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
      try {
        return decodeURIComponent(String(str).replace(/\+/g, " "));
      } catch (e) {
        return String(str);
      }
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

  // ---- node crypto (random family; hashes are stubs) ----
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
    getCiphers: function () { return []; },
    getHashes: function () { return []; },
    getCurves: function () { return []; },
    createHash: function () { throw notImplemented("crypto.createHash"); },
    createHmac: function () { throw notImplemented("crypto.createHmac"); },
    createCipheriv: function () {
      throw notImplemented("crypto.createCipheriv");
    },
    createDecipheriv: function () {
      throw notImplemented("crypto.createDecipheriv");
    },
    createSign: function () { throw notImplemented("crypto.createSign"); },
    createVerify: function () {
      throw notImplemented("crypto.createVerify");
    },
    generateKeyPair: function () {
      throw notImplemented("crypto.generateKeyPair");
    },
    pbkdf2: function () { throw notImplemented("crypto.pbkdf2"); },
    pbkdf2Sync: function () { throw notImplemented("crypto.pbkdf2Sync"); },
    scrypt: function () { throw notImplemented("crypto.scrypt"); },
    scryptSync: function () { throw notImplemented("crypto.scryptSync"); },
    hkdf: function () { throw notImplemented("crypto.hkdf"); }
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
      rl.close = function () { rl.emit("close"); };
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
          } else rl.emit("line", line);
        }
      }
      input.on("data", onData);
      input.on("end", function () {
        if (buffer.length) {
          if (questionCallback) questionCallback(buffer);
          else rl.emit("line", buffer);
          buffer = "";
        }
        rl.emit("close");
      });
      if (input.resume) input.resume();
      return rl;
    },
    clearLine: function () { return true; },
    clearScreenDown: function () { return true; },
    cursorTo: function () { return true; },
    moveCursor: function () { return true; }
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
  defMethod(vmScriptProto, "runInContext", function () {
    throw notImplemented("vm.Script.runInContext");
  });
  defMethod(vmScriptProto, "runInNewContext", function () {
    throw notImplemented("vm.Script.runInNewContext");
  });
  var vmModule = {
    Script: VmScript,
    runInThisContext: function (code) { return (0, eval)(String(code)); },
    compileFunction: function (code, params) {
      return indirectEval("(function(" + (params || []).join(",") + "){" +
        code + "\n})");
    },
    createContext: function () { throw notImplemented("vm.createContext"); },
    runInContext: function () { throw notImplemented("vm.runInContext"); },
    runInNewContext: function () {
      throw notImplemented("vm.runInNewContext");
    },
    isContext: function () { return false; },
    measureMemory: function () { throw notImplemented("vm.measureMemory"); }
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
    PerformanceObserver: function () {
      throw notImplemented("perf_hooks.PerformanceObserver");
    },
    constants: {},
    monitorEventLoopDelay: function () {
      throw notImplemented("perf_hooks.monitorEventLoopDelay");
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
  function moduleNotFound(request, fromDir) {
    var err = new Error("Cannot find module '" + request + "'" +
      (fromDir ? "\nRequire stack:\n- " + fromDir : ""));
    err.code = "MODULE_NOT_FOUND";
    err.requireStack = fromDir ? [fromDir] : [];
    return err;
  }
  var REQUIRE_CONDITIONS = ["node", "require", "default"];
  var IMPORT_CONDITIONS = ["node", "import", "default"];
  function resolveRequest(request, fromDir, conditions) {
    conditions = conditions || REQUIRE_CONDITIONS;
    if (typeof request !== "string")
      throw invalidArgType("id", "string", request);
    var builtinName = request.startsWith("node:")
      ? request.slice(5) : request;
    if (Object.prototype.hasOwnProperty.call(nodeBuiltins, builtinName))
      return { builtin: builtinName };
    if (request.startsWith("node:")) throw moduleNotFound(request, fromDir);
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
    if (!resolved) throw moduleNotFound(request, fromDir);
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
    function requireFn(request) {
      var resolved = resolveRequest(request, fromDir,
        REQUIRE_CONDITIONS);
      if (resolved.builtin) return nodeBuiltins[resolved.builtin];
      return loadModuleFile(resolved.filename, parentModule);
    }
    requireFn.resolve = function (request) {
      var resolved = resolveRequest(request, fromDir,
        REQUIRE_CONDITIONS);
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
    return makeRequire(dir, null);
  }
  Module.createRequire = createRequire;

  // ---- builtin registry ----
  var eventsModule = EventEmitter;
  eventsModule.EventEmitter = EventEmitter;
  eventsModule.once = eeOncePromise;
  eventsModule.on = function () {
    throw notImplemented("events.on (async iterator)");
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
  eventsModule.getEventListeners = function (emitter, type) {
    return emitter.listeners(type);
  };
  var nodeBuiltins = {
    assert: assertModule,
    "assert/strict": assertModule,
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
    punycode: stubModule("punycode", ["encode", "decode", "toASCII", "toUnicode"]),
    querystring: querystringModule,
    readline: readlineModule,
    "readline/promises": readlineModule,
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
  nodeBuiltins.module = moduleModule;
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
      try { rec.callback.apply(null, rec.args); }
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

