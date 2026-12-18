// tok-js Deno + Bun compat layer (RT5, 2026-12-18) -- CLI ONLY.
//
// This file is not standalone: scripts/gen_runtime_prelude.py
// splices it into runtime/prelude.js after
// runtime/node_compat.js, inside the prelude closure, so it
// shares the host bridge (RT5 ops 9060..9089 in jit_shim.c:
// spawn / localhost HTTP serve / password hashing / lseek),
// the WinterTC layer (Blob/Request/Response/streams) and the
// RT4 Node layer (process/fs/path/Buffer). Pluto's prelude
// never includes it: page realms gain no Deno/Bun globals
// (probed -- see docs/RUNTIME-COMPAT.md RT5).
//
// Security: the CLI is a local runtime. Deno.* / Bun.* here are
// host powers by design; there is NO sandbox claim and the
// Deno permission API reports "granted" for exactly that
// reason (documented bound, not a faked permission model --
// revoking cannot drop OS powers this process already has).
// Versions are honest: Bun.version / Deno.version.deno report
// the tok-js version, not a Bun/Deno release. Unsupported
// surface (Bun.build, Deno.connect/listen/dlopen, WebSocket
// upgrade, TS/JSX transpiling, ...) is present as honest
// stubs throwing NotSupported, never silent no-ops. Partials
// are listed in docs/RUNTIME-COMPAT.md RT5.

  // ---- small helpers ----
  function rt5NotSupported(what) {
    var err = new Error(what + " is not implemented in tok-js (RT5 stub)");
    err.name = "NotSupportedError";
    err.code = "ERR_NOT_IMPLEMENTED";
    return err;
  }
  function rt5Stub(what) {
    return function () { throw rt5NotSupported(what); };
  }
  function bytesOfInput(input, what) {
    if (typeof input === "string") return utf8Encode(input);
    if (blobBrand.has(input)) return blobBrand.get(input).bytes.slice();
    if (isArrayBuffer(input) || isTypedArray(input) ||
        dataViewBrand.has(input))
      return toBytes(input, what || "bytes");
    if (Array.isArray(input)) return input.slice();
    throw new TypeError((what || "input") +
      ": expected string, Blob, ArrayBuffer or typed array");
  }
  function hexOfBytes(bytes) {
    var out = "";
    for (var i = 0; i < bytes.length; i++)
      out += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
    return out;
  }
  var MIME_TYPES = {
    txt: "text/plain;charset=utf-8", text: "text/plain;charset=utf-8",
    html: "text/html;charset=utf-8", htm: "text/html;charset=utf-8",
    css: "text/css;charset=utf-8",
    js: "text/javascript;charset=utf-8",
    mjs: "text/javascript;charset=utf-8",
    cjs: "text/javascript;charset=utf-8",
    ts: "text/typescript;charset=utf-8",
    json: "application/json;charset=utf-8",
    xml: "application/xml;charset=utf-8",
    svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg",
    jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
    ico: "image/x-icon", pdf: "application/pdf",
    wasm: "application/wasm", md: "text/markdown;charset=utf-8",
    csv: "text/csv;charset=utf-8", gz: "application/gzip",
    zip: "application/zip", tar: "application/x-tar",
    mp3: "audio/mpeg", mp4: "video/mp4", wav: "audio/wav",
    bin: "application/octet-stream"
  };
  function mimeForPath(path) {
    var dot = String(path).lastIndexOf(".");
    if (dot < 0) return "application/octet-stream";
    var ext = String(path).slice(dot + 1).toLowerCase();
    return MIME_TYPES[ext] || "application/octet-stream";
  }
  function signalName(num) { return SIGNAL_NAMES[num] || null; }
  function signalNumber(sig, fallback) {
    if (sig === undefined || sig === null)
      return fallback === undefined ? 15 : fallback;
    if (typeof sig === "number") return sig | 0;
    var num = SIGNAL_NUMBERS[String(sig)];
    if (num === undefined)
      throw new TypeError("Invalid signal: " + sig);
    return num;
  }

  // ---- event-loop integration ----
  // Spawned children and HTTP servers are ref'd work: they keep
  // the process alive until they exit / are stopped (or unref'd).
  // The RT4 loop wrapper only knows timers/immediates/stdin/
  // signals, so while RT5 ref'd work exists we hold a ref'd
  // interval timer and cap loop sleeps at 5 ms so the outer
  // wrapper polls host spawn/serve state promptly. The timer is
  // cleared the moment the last ref'd item goes away, which is
  // what lets beforeExit/exit fire afterwards.
  var rt5ActiveSpawns = new Map();  // host id -> spawn record
  var rt5ActiveServers = new Map(); // host id -> server record
  var rt5RefdExtra = 0;             // e.g. pending Deno.stdin reads
  var rt5KeepAliveTimer = null;
  function rt5HasRefdWork() {
    if (rt5RefdExtra > 0) return true;
    var found = false;
    rt5ActiveSpawns.forEach(function (rec) {
      if (rec.refd && !rec.exited) found = true;
    });
    rt5ActiveServers.forEach(function (rec) {
      if (rec.refd && !rec.stopped) found = true;
    });
    return found;
  }
  function rt5UpdateKeepAlive() {
    if (rt5HasRefdWork()) {
      loopSleepCapMs = 5;
      if (!rt5KeepAliveTimer)
        rt5KeepAliveTimer = setIntervalFn(function () {}, 250);
    } else {
      if (rt5KeepAliveTimer) {
        clearTimer(rt5KeepAliveTimer);
        rt5KeepAliveTimer = null;
      }
      loopSleepCapMs = (stdinActive && !stdinEnded) ? 10 : 1000;
    }
  }

  // ---- spawn core (Bun.spawn / Deno.Command over ops 9060..) ----
  // Record: accumulated stdout/stderr byte arrays (streams are
  // views over the accumulation; memory bound documented),
  // exit waiters, data listeners for live stream pulls.
  function spawnCore(cmd, options) {
    options = options || {};
    if (!Array.isArray(cmd) || cmd.length === 0)
      throw new TypeError("spawn: cmd must be a non-empty array");
    var cmdStrings = cmd.map(function (part) { return String(part); });
    function modeOf(value, fallback) {
      if (value === undefined) return fallback;
      if (value === "pipe" || value === "piped") return 1;
      if (value === "inherit") return 0;
      if (value === "ignore" || value === "null") return 2;
      return -1; // caller handles Blob/file/fd shapes
    }
    var stdinMode = modeOf(options.stdin, 0);
    var stdoutMode = modeOf(options.stdout, 0);
    var stderrMode = modeOf(options.stderr, 0);
    var stdinData = null;
    if (stdinMode < 0) {
      // Blob / bytes / string stdin: pipe it in, then close.
      stdinData = bytesOfInput(options.stdin, "spawn stdin");
      stdinMode = 1;
    }
    if (stdoutMode < 0 || stderrMode < 0)
      throw rt5NotSupported(
        "spawn stdout/stderr redirection to a file or fd");
    var envPairs = null;
    if (options.env !== undefined && options.env !== null) {
      envPairs = [];
      var envObj = options.env;
      Object.keys(envObj).forEach(function (key) {
        if (envObj[key] === undefined) return;
        envPairs.push([b64OfString(key),
                       b64OfString(String(envObj[key]))]);
      });
    }
    var meta = {
      cmd: cmdStrings.map(b64OfString),
      cwd: options.cwd !== undefined && options.cwd !== null
        ? b64OfString(pathModule.resolve(String(options.cwd)))
        : null,
      env: envPairs,
      stdin: stdinMode, stdout: stdoutMode, stderr: stderrMode
    };
    var id = host(9060, 0, bytesToB64(utf8Encode(
      JSON.stringify(meta))), "");
    if (id < 0) {
      var errno = -id;
      var err = nodeError(errno, "spawn", cmdStrings[0]);
      err.path = cmdStrings[0];
      throw err;
    }
    var rec = {
      id: id, pid: 0, cmd: cmdStrings,
      stdinMode: stdinMode, stdoutMode: stdoutMode,
      stderrMode: stderrMode,
      stdoutBytes: [], stderrBytes: [],
      exited: false, code: null, signal: null, killed: false,
      refd: true, waiters: [], listeners: [],
      onExit: typeof options.onExit === "function"
        ? options.onExit : null,
      stdinClosed: false
    };
    rt5ActiveSpawns.set(id, rec);
    if (stdinData !== null) {
      if (stdinData.length)
        host(9062, id, bytesToB64(stdinData), "");
      host(9063, id, "", "");
      rec.stdinClosed = true;
    }
    if (options.signal && typeof options.signal.addEventListener
        === "function") {
      if (options.signal.aborted) spawnKill(rec, 15);
      else options.signal.addEventListener("abort", function () {
        spawnKill(rec, 15);
      });
    }
    if (typeof options.timeout === "number" && options.timeout > 0) {
      var timeoutTimer = setTimeoutFn(function () {
        if (!rec.exited) spawnKill(rec, 15);
      }, options.timeout);
      timeoutBrand.get(timeoutTimer).refd = false;
    }
    // First poll fills pid even before any output.
    spawnPoll(rec);
    rt5UpdateKeepAlive();
    return rec;
  }
  function spawnNotify(rec) {
    var listeners = rec.listeners.slice();
    rec.listeners = [];
    listeners.forEach(function (fn) { fn(); });
  }
  function spawnPoll(rec) {
    if (rec.exited) return true;
    var result = nodeHostJson(9061, rec.id, "", "");
    if (result.error) return false;
    if (result.pid) rec.pid = result.pid;
    var progressed = false;
    if (result.stdout) {
      var outBytes = b64ToBytes(result.stdout);
      if (outBytes.length) {
        rec.stdoutBytes = rec.stdoutBytes.concat(outBytes);
        progressed = true;
      }
    }
    if (result.stderr) {
      var errBytes = b64ToBytes(result.stderr);
      if (errBytes.length) {
        rec.stderrBytes = rec.stderrBytes.concat(errBytes);
        progressed = true;
      }
    }
    if (result.exited) {
      rec.exited = true;
      rec.killed = true; // Bun: killed reads true after exit
      rec.code = result.code;
      rec.signal = result.signal ? signalName(result.signal) : null;
      rt5ActiveSpawns.delete(rec.id);
      host(9065, rec.id, "", "");
      var waiters = rec.waiters.slice();
      rec.waiters = [];
      waiters.forEach(function (resolve) { resolve(rec.code); });
      spawnNotify(rec);
      rt5UpdateKeepAlive();
      if (rec.onExit) {
        var onExit = rec.onExit;
        queueTask(function () {
          onExit(rec, rec.code, rec.signal, null);
        });
      }
      return true;
    }
    if (progressed) spawnNotify(rec);
    return progressed;
  }
  function spawnWait(rec) {
    if (rec.exited) return Promise.resolve(rec.code);
    return new Promise(function (resolve) {
      rec.waiters.push(resolve);
    });
  }
  function spawnKill(rec, sig) {
    if (rec.exited) return false;
    rec.killed = true;
    var r = host(9064, rec.id, String(signalNumber(sig)), "");
    return r === 0;
  }
  function spawnWriteStdin(rec, bytes) {
    if (rec.stdinMode !== 1 || rec.stdinClosed)
      throw new TypeError("spawn stdin is not a pipe");
    if (!bytes.length) return 0;
    var written = host(9062, rec.id, bytesToB64(bytes), "");
    if (written < 0) throw nodeError(-written, "write");
    return written;
  }
  function spawnCloseStdin(rec) {
    if (rec.stdinClosed) return;
    rec.stdinClosed = true;
    if (rec.stdinMode === 1) host(9063, rec.id, "", "");
  }
  // ReadableStream view over a spawn record's accumulated bytes.
  function spawnReadable(rec, which) {
    var offset = 0;
    return new ReadableStream({
      pull: function (controller) {
        var bytes = which === "stdout"
          ? rec.stdoutBytes : rec.stderrBytes;
        if (offset < bytes.length) {
          var chunk = bytes.slice(offset);
          offset = bytes.length;
          controller.enqueue(new Uint8ArrayCtor(chunk));
          return undefined;
        }
        if (rec.exited) {
          controller.close();
          return undefined;
        }
        return new Promise(function (resolve) {
          rec.listeners.push(resolve);
        }).then(function () {
          var next = which === "stdout"
            ? rec.stdoutBytes : rec.stderrBytes;
          if (offset < next.length) {
            var chunk2 = next.slice(offset);
            offset = next.length;
            controller.enqueue(new Uint8ArrayCtor(chunk2));
          } else if (rec.exited) {
            controller.close();
          }
        });
      }
    });
  }
  function spawnSyncCore(cmd, options) {
    var rec = spawnCore(cmd, options);
    // Blocking wait, Bun.spawnSync / Deno outputSync shape:
    // poll-drain so a chatty child cannot deadlock on a full
    // pipe. The event loop does not run meanwhile (documented).
    while (!rec.exited) {
      if (!spawnPoll(rec)) sleepMs(1);
    }
    return rec;
  }

  // ---- HTTP server core (Bun.serve / Deno.serve, ops 9070..) ----
  // One request per connection, Connection: close, buffered
  // request/response bodies (localhost-shaped; documented).
  var serverRequestInfo = new WeakMap();
  function serveCore(options, handler, flavor) {
    options = options || {};
    var hostname = options.hostname !== undefined
      ? String(options.hostname) : "0.0.0.0";
    var port = options.port !== undefined
      ? Number(options.port)
      : (flavor === "deno" ? 8000 : 3000);
    var meta = { host: b64OfString(hostname), port: port | 0 };
    var result = nodeHostJson(9070, 0,
      bytesToB64(utf8Encode(JSON.stringify(meta))), "");
    if (result.error) {
      var err = nodeError(result.error, "listen",
        hostname + ":" + port);
      throw err;
    }
    var rec = {
      id: result.id, port: result.port,
      hostname: stringOfB64(result.hostname) || hostname,
      handler: handler, flavor: flavor,
      refd: true, stopped: false, pendingRequests: 0,
      onError: typeof options.error === "function" ? options.error
        : typeof options.onError === "function" ? options.onError
        : null,
      finishedWaiters: []
    };
    rt5ActiveServers.set(rec.id, rec);
    rt5UpdateKeepAlive();
    return rec;
  }
  function serveStop(rec) {
    if (rec.stopped) return;
    rec.stopped = true;
    rt5ActiveServers.delete(rec.id);
    host(9073, rec.id, "", "");
    var waiters = rec.finishedWaiters.slice();
    rec.finishedWaiters = [];
    waiters.forEach(function (resolve) { resolve(); });
    rt5UpdateKeepAlive();
  }
  function serveRespond(rec, reqId, response) {
    var rb = responseBrand.get(response);
    var headerPairs = [];
    headersBrand.get(rb.headers).list.forEach(function (pair) {
      headerPairs.push([b64OfString(pair[0]), b64OfString(pair[1])]);
    });
    function send(bodyBytes) {
      var meta = {
        req: reqId, status: rb.status,
        statusText: b64OfString(rb.statusText || ""),
        headers: headerPairs
      };
      host(9072, rec.id,
        bytesToB64(utf8Encode(JSON.stringify(meta))),
        bytesToB64(bodyBytes || []));
      rec.pendingRequests--;
    }
    if (rb.bodyStream && !rb.bodyBytes) {
      var reader = rb.bodyStream.getReader();
      var chunks = [];
      (function pump() {
        reader.read().then(function (result) {
          if (result.done) {
            var all = [];
            chunks.forEach(function (chunk) {
              all = all.concat(toBytes(chunk, "response chunk"));
            });
            send(all);
          } else {
            chunks.push(result.value);
            pump();
          }
        }, function () { send([]); });
      })();
    } else {
      send(rb.bodyBytes || []);
    }
  }
  function servePoll(rec) {
    if (rec.stopped) return false;
    var result = nodeHostJson(9071, rec.id, "", "");
    if (!result || result.none || result.error) return false;
    var reqId = result.req;
    rec.pendingRequests++;
    var path = stringOfB64(result.path) || "/";
    var hostForUrl = rec.hostname === "0.0.0.0" ||
        rec.hostname === "::"
      ? "127.0.0.1" : rec.hostname;
    var url = "http://" + hostForUrl + ":" + rec.port + path;
    var headers = new Headers();
    (result.headers || []).forEach(function (pair) {
      try {
        headers.append(stringOfB64(pair[0]), stringOfB64(pair[1]));
      } catch (e) { /* skip malformed header */ }
    });
    var method = result.method || "GET";
    var bodyBytes = result.body ? b64ToBytes(result.body) : [];
    var request;
    try {
      request = new Request(url, {
        method: method, headers: headers,
        body: (method === "GET" || method === "HEAD" ||
               bodyBytes.length === 0)
          ? undefined : bufferFromBytes(bodyBytes)
      });
    } catch (e) {
      rec.pendingRequests--;
      return true;
    }
    var info = {
      remoteAddr: {
        transport: "tcp",
        hostname: stringOfB64(result.remote) || "127.0.0.1",
        port: result.remotePort || 0
      },
      completed: Promise.resolve()
    };
    serverRequestInfo.set(request, info);
    var outcome;
    try {
      outcome = rec.handler(request, info);
    } catch (e) {
      outcome = Promise.reject(e);
    }
    Promise.resolve(outcome).then(function (response) {
      if (response === undefined || response === null) {
        // Bun: undefined from fetch handler is a 404. Deno
        // treats it as a handler error (500).
        response = rec.flavor === "bun"
          ? new Response("404 Not Found", { status: 404 })
          : new Response("Internal Server Error", { status: 500 });
      } else if (!responseBrand.has(response)) {
        response = new Response(String(response));
      }
      serveRespond(rec, reqId, response);
    }, function (error) {
      if (rec.onError) {
        var handled;
        try { handled = rec.onError(error); }
        catch (e) { handled = null; }
        Promise.resolve(handled).then(function (response) {
          serveRespond(rec, reqId,
            responseBrand.has(response) ? response
              : new Response("Internal Server Error",
                             { status: 500 }));
        });
      } else {
        engineConsole.error(error);
        serveRespond(rec, reqId,
          new Response("Internal Server Error", { status: 500 }));
      }
    });
    return true;
  }

  // Outer loop wrapper: poll RT5 host state before the RT4
  // wrapper runs timers/immediates/stdin. Installed last, so
  // cli.tok's captured __tokLoopStep is this one.
  var rt5InnerLoopStep = loopStep;
  loopStep = function () {
    var progressed = false;
    rt5ActiveSpawns.forEach(function (rec) {
      if (spawnPoll(rec)) progressed = true;
    });
    rt5ActiveServers.forEach(function (rec) {
      if (servePoll(rec)) progressed = true;
    });
    if (progressed) return 1;
    return rt5InnerLoopStep();
  };

  // ---- Bun.hash: wyhash64 (exact vs Bun 1.4.4 oracle) ----
  var WY_SECRET = [0xa0761d6478bd642fn, 0xe7037ed1a0b428dbn,
                   0x8ebc6af09c88c6e3n, 0x589965cc75374cc3n];
  function wyMum(a, b) {
    var r = a * b;
    return [r & MASK64, (r >> 64n) & MASK64];
  }
  function wyMix(a, b) {
    var parts = wyMum(a, b);
    return parts[0] ^ parts[1];
  }
  function wyRead64(bytes, offset) {
    var v = 0n;
    for (var i = 7; i >= 0; i--)
      v = (v << 8n) | BigInt(bytes[offset + i]);
    return v;
  }
  function wyRead32(bytes, offset) {
    return BigInt(bytes[offset] | (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) &
      0xffffffffn;
  }
  function wyhash64(bytes, seed) {
    seed = BigInt(seed || 0) & MASK64;
    seed ^= wyMix(seed ^ WY_SECRET[0], WY_SECRET[1]);
    var len = bytes.length;
    var a = 0n, b = 0n;
    if (len <= 16) {
      if (len >= 4) {
        a = (wyRead32(bytes, 0) << 32n) |
            wyRead32(bytes, (len >> 3) << 2);
        b = (wyRead32(bytes, len - 4) << 32n) |
            wyRead32(bytes, len - 4 - ((len >> 3) << 2));
      } else if (len > 0) {
        a = (BigInt(bytes[0]) << 16n) |
            (BigInt(bytes[len >> 1]) << 8n) |
            BigInt(bytes[len - 1]);
      }
    } else {
      var remaining = len, offset = 0;
      if (remaining > 48) {
        var seed1 = seed, seed2 = seed;
        while (remaining > 48) {
          seed = wyMix(wyRead64(bytes, offset) ^ WY_SECRET[1],
                       wyRead64(bytes, offset + 8) ^ seed);
          seed1 = wyMix(wyRead64(bytes, offset + 16) ^ WY_SECRET[2],
                        wyRead64(bytes, offset + 24) ^ seed1);
          seed2 = wyMix(wyRead64(bytes, offset + 32) ^ WY_SECRET[3],
                        wyRead64(bytes, offset + 40) ^ seed2);
          offset += 48;
          remaining -= 48;
        }
        seed ^= seed1 ^ seed2;
      }
      while (remaining > 16) {
        seed = wyMix(wyRead64(bytes, offset) ^ WY_SECRET[1],
                     wyRead64(bytes, offset + 8) ^ seed);
        remaining -= 16;
        offset += 16;
      }
      a = wyRead64(bytes, len - 16);
      b = wyRead64(bytes, len - 8);
    }
    a ^= WY_SECRET[1];
    b ^= seed;
    var parts = wyMum(a, b);
    return wyMix(parts[0] ^ WY_SECRET[0] ^ BigInt(len),
                 parts[1] ^ WY_SECRET[1]);
  }
  function bunHash(input, seed) {
    return wyhash64(bytesOfInput(input, "Bun.hash"), seed);
  }

  // ---- CryptoHasher digests ----
  // SHA-1/256/384/512 reuse the WinterTC implementations;
  // SHA-224 / SHA-512-256 are IV variants; MD5 and BLAKE2b
  // are implemented here. MD4 is an honest unsupported throw.
  function sha256Family(bytes, initial, outWords) {
    var h = initial.slice();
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
    return wordsToBytes(h.slice(0, outWords), 4);
  }
  var SHA224_H = [0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939,
                  0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4];
  var SHA512_256_H = [
    0x22312194fc2bf72cn, 0x9f555fa3c84c64c2n,
    0x2393b86b6f53b151n, 0x963877195940eabdn,
    0x96283ee2a88effe3n, 0xbe5e1e2553863992n,
    0x2b0199fc2c85b8aan, 0x0eb72ddc81c52ca2n];
  var MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  var MD5_K = [];
  for (var md5i = 0; md5i < 64; md5i++)
    MD5_K.push(Math.floor(Math.abs(Math.sin(md5i + 1)) *
                          4294967296) | 0);
  function md5(bytes) {
    var a0 = 0x67452301, b0 = 0xefcdab89,
        c0 = 0x98badcfe, d0 = 0x10325476;
    var data = bytes.slice();
    var bitLen = bytes.length * 8;
    data.push(0x80);
    while (data.length % 64 !== 56) data.push(0);
    for (var i = 0; i < 8; i++)
      data.push(Math.floor(bitLen / Math.pow(2, i * 8)) & 255);
    function rotl(x, n) { return (x << n) | (x >>> (32 - n)); }
    for (var block = 0; block < data.length; block += 64) {
      var m = [];
      for (i = 0; i < 16; i++) {
        var o = block + i * 4;
        m[i] = data[o] | (data[o + 1] << 8) |
          (data[o + 2] << 16) | (data[o + 3] << 24);
      }
      var a = a0, b = b0, c = c0, d = d0;
      for (i = 0; i < 64; i++) {
        var f, g;
        if (i < 16) { f = (b & c) | (~b & d); g = i; }
        else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
        else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
        else { f = c ^ (b | ~d); g = (7 * i) % 16; }
        var tmp = d;
        d = c;
        c = b;
        b = (b + rotl((a + f + MD5_K[i] + m[g]) | 0, MD5_S[i])) | 0;
        a = tmp;
      }
      a0 = (a0 + a) | 0; b0 = (b0 + b) | 0;
      c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
    }
    var out = [];
    [a0, b0, c0, d0].forEach(function (word) {
      for (var i = 0; i < 4; i++) out.push((word >>> (i * 8)) & 255);
    });
    return out;
  }
  var BLAKE2_IV = [
    0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn,
    0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
    0x510e527fade682d1n, 0x9b05688c2b3e6c1fn,
    0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];
  var BLAKE2_SIGMA = [
    [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
    [14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3],
    [11,8,12,0,5,2,15,13,10,14,3,6,7,1,9,4],
    [7,9,3,1,13,12,11,14,2,6,5,10,4,0,15,8],
    [9,0,5,7,2,4,10,15,14,1,11,12,6,8,3,13],
    [2,12,6,10,0,11,8,3,4,13,7,5,15,14,1,9],
    [12,5,1,15,14,13,4,10,0,7,6,3,9,2,8,11],
    [13,11,7,14,12,1,3,9,5,0,15,4,8,6,2,10],
    [6,15,14,9,11,3,0,8,12,2,13,7,1,4,10,5],
    [10,2,8,4,7,6,1,5,15,11,9,14,3,12,13,0],
    [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
    [14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3]];
  function blake2b(bytes, outLen) {
    var h = BLAKE2_IV.slice();
    h[0] ^= 0x01010000n ^ BigInt(outLen);
    function rotr(x, n) {
      var bn = BigInt(n);
      return ((x >> bn) | (x << (64n - bn))) & MASK64;
    }
    function read64(offset) {
      var v = 0n;
      for (var i = 7; i >= 0; i--)
        v = (v << 8n) | BigInt(bytes[offset + i] || 0);
      return v;
    }
    function compress(blockOffset, count, last) {
      var m = [];
      for (var i = 0; i < 16; i++)
        m.push(read64(blockOffset + i * 8));
      var v = h.concat(BLAKE2_IV);
      v[12] ^= BigInt(count) & MASK64;
      v[13] ^= BigInt(Math.floor(count / 4294967296));
      if (last) v[14] = ~v[14] & MASK64;
      function g(a, b, c, d, x, y) {
        v[a] = (v[a] + v[b] + x) & MASK64;
        v[d] = rotr(v[d] ^ v[a], 32);
        v[c] = (v[c] + v[d]) & MASK64;
        v[b] = rotr(v[b] ^ v[c], 24);
        v[a] = (v[a] + v[b] + y) & MASK64;
        v[d] = rotr(v[d] ^ v[a], 16);
        v[c] = (v[c] + v[d]) & MASK64;
        v[b] = rotr(v[b] ^ v[c], 63);
      }
      for (var round = 0; round < 12; round++) {
        var s = BLAKE2_SIGMA[round];
        g(0, 4, 8, 12, m[s[0]], m[s[1]]);
        g(1, 5, 9, 13, m[s[2]], m[s[3]]);
        g(2, 6, 10, 14, m[s[4]], m[s[5]]);
        g(3, 7, 11, 15, m[s[6]], m[s[7]]);
        g(0, 5, 10, 15, m[s[8]], m[s[9]]);
        g(1, 6, 11, 12, m[s[10]], m[s[11]]);
        g(2, 7, 8, 13, m[s[12]], m[s[13]]);
        g(3, 4, 9, 14, m[s[14]], m[s[15]]);
      }
      for (var i2 = 0; i2 < 8; i2++)
        h[i2] = (h[i2] ^ v[i2] ^ v[i2 + 8]) & MASK64;
    }
    var offset = 0;
    var remaining = bytes.length;
    if (remaining === 0) {
      compress(0, 0, true);
    } else {
      while (remaining > 128) {
        offset += 128;
        remaining -= 128;
        compress(offset - 128, offset, false);
      }
      compress(offset, bytes.length, true);
    }
    var out = [];
    for (var wi = 0; wi < 8 && out.length < outLen; wi++) {
      for (var bi = 0; bi < 8 && out.length < outLen; bi++)
        out.push(Number((h[wi] >> BigInt(bi * 8)) & 255n));
    }
    return out;
  }
  function digestBytes(algorithm, bytes) {
    var algo = String(algorithm).toLowerCase().replace(/_/g, "-");
    if (algo === "md5") return md5(bytes);
    if (algo === "sha1") return sha1(bytes);
    if (algo === "sha224") return sha256Family(bytes, SHA224_H, 7);
    if (algo === "sha256") return sha256(bytes);
    if (algo === "sha384") return sha512Family(bytes, SHA384_H, 6);
    if (algo === "sha512") return sha512Family(bytes, SHA512_H, 8);
    if (algo === "sha512-256")
      return sha512Family(bytes, SHA512_256_H, 4);
    if (algo === "blake2b256") return blake2b(bytes, 32);
    if (algo === "blake2b512") return blake2b(bytes, 64);
    throw new Error("Unsupported algorithm \"" + algorithm + "\"");
  }
  function digestEncode(bytes, encoding) {
    if (encoding === undefined || encoding === null)
      return makeBuffer(bytes);
    var enc = String(encoding).toLowerCase();
    if (enc === "hex") return hexOfBytes(bytes);
    if (enc === "base64") return bytesToB64(bytes);
    if (enc === "base64url")
      return bytesToB64(bytes).replace(/\+/g, "-")
        .replace(/\//g, "_").replace(/=+$/, "");
    if (enc === "buffer") return makeBuffer(bytes);
    throw new TypeError("Unsupported digest encoding: " + encoding);
  }
  var cryptoHasherBrand = new WeakMap();
  function CryptoHasher(algorithm, key) {
    requireNew(this, CryptoHasher, "CryptoHasher");
    if (key !== undefined)
      throw rt5NotSupported("CryptoHasher keyed hashing (HMAC)");
    // Validate eagerly, like Bun (ctor message has no quotes;
    // the static hash() message does).
    try {
      digestBytes(algorithm, []);
    } catch (e) {
      throw new Error("Unsupported algorithm " + algorithm);
    }
    cryptoHasherBrand.set(this, {
      algorithm: String(algorithm), chunks: [], digested: null
    });
  }
  var cryptoHasherProto = {};
  defMethod(cryptoHasherProto, "update", function (input) {
    var b = brand(cryptoHasherBrand, this, "CryptoHasher.update");
    b.chunks = b.chunks.concat(bytesOfInput(input, "update"));
    return this;
  });
  defMethod(cryptoHasherProto, "digest", function (encoding) {
    var b = brand(cryptoHasherBrand, this, "CryptoHasher.digest");
    // Bun: digest() resets the hasher (a second digest is the
    // empty-input hash; update() starts a fresh message).
    var out = digestBytes(b.algorithm, b.chunks);
    b.chunks = [];
    return digestEncode(out, encoding);
  });
  defMethod(cryptoHasherProto, "copy", function () {
    var b = brand(cryptoHasherBrand, this, "CryptoHasher.copy");
    var out = new CryptoHasher(b.algorithm);
    cryptoHasherBrand.get(out).chunks = b.chunks.slice();
    return out;
  });
  iface("CryptoHasher", CryptoHasher, cryptoHasherProto);
  CryptoHasher.hash = function (algorithm, input, encoding) {
    return digestEncode(
      digestBytes(algorithm, bytesOfInput(input, "hash")), encoding);
  };
  function makeHasherClass(name, algorithm) {
    function Hasher() {
      requireNew(this, Hasher, name);
      cryptoHasherBrand.set(this, {
        algorithm: algorithm, chunks: [], digested: null
      });
    }
    var proto = Object.create(cryptoHasherProto);
    iface(name, Hasher, proto);
    Hasher.hash = function (input, encoding) {
      return digestEncode(
        digestBytes(algorithm, bytesOfInput(input, "hash")),
        encoding);
    };
    return Hasher;
  }

  // ---- Bun.password (real argon2id / bcrypt via host libs) ----
  function passwordOptions(options) {
    var opts = { algorithm: "argon2id", cost: 10,
                 memoryCost: 65536, timeCost: 2 };
    if (typeof options === "string") opts.algorithm = options;
    else if (options && typeof options === "object") {
      if (options.algorithm) opts.algorithm = String(options.algorithm);
      if (options.cost !== undefined) opts.cost = options.cost | 0;
      if (options.memoryCost !== undefined)
        opts.memoryCost = options.memoryCost | 0;
      if (options.timeCost !== undefined)
        opts.timeCost = options.timeCost | 0;
    }
    if (opts.algorithm !== "argon2id" && opts.algorithm !== "bcrypt")
      throw new Error("Unsupported password algorithm: " +
                      opts.algorithm);
    return opts;
  }
  function passwordHashSync(password, options) {
    var opts = passwordOptions(options);
    var meta = JSON.stringify({
      algo: opts.algorithm, cost: opts.cost,
      memory: opts.memoryCost, time: opts.timeCost
    });
    var encoded = host(9080, 0, b64OfString(String(password)),
                       meta, true);
    if (!encoded)
      throw rt5NotSupported("Bun.password (" + opts.algorithm +
        ": host library libargon2/libcrypt unavailable)");
    return encoded;
  }
  function passwordVerifySync(password, hash) {
    var result = host(9081, 0, b64OfString(String(password)),
                      b64OfString(String(hash)));
    if (result < 0)
      throw new Error("Password verification failed with error " +
                      "\"UnsupportedAlgorithm\"");
    return result === 1;
  }
  var bunPassword = {
    hash: function (password, options) {
      return Promise.resolve().then(function () {
        return passwordHashSync(password, options);
      });
    },
    hashSync: passwordHashSync,
    verify: function (password, hash) {
      return Promise.resolve().then(function () {
        return passwordVerifySync(password, hash);
      });
    },
    verifySync: passwordVerifySync
  };

  // ---- Bun.file / Bun.write ----
  // A BunFile is a Blob with a path: size/type are snapshotted
  // at creation (matching Bun), reads fetch current bytes
  // truncated to the snapshot size.
  var bunFileBrand = new WeakMap();
  function makeBunFile(path, options) {
    options = options || {};
    var resolved = resolveFsPath(path);
    var stat = statSyncInternal(resolved, true);
    var size = stat && stat.isFile() ? stat.size : 0;
    var type = options.type !== undefined
      ? normalizeBlobType(options.type) : mimeForPath(resolved);
    var file = Object.create(blobProto);
    blobBrand.set(file, { bytes: [], type: type,
                          name: resolved, lastModified: undefined });
    var rec = {
      path: resolved, size: size, type: type,
      offset: options._offset || 0
    };
    if (options._size !== undefined) rec.size = options._size;
    bunFileBrand.set(file, rec);
    Object.defineProperty(file, "size", {
      get: function () { return rec.size; },
      enumerable: true, configurable: true
    });
    Object.defineProperty(file, "type", {
      get: function () { return rec.type; },
      enumerable: true, configurable: true
    });
    Object.defineProperty(file, "name", {
      value: resolved, enumerable: true, configurable: true
    });
    function readBytes() {
      var result = nodeHostJson(9021, 0, b64OfString(rec.path), "");
      if (result.error)
        throw nodeError(result.error, "open", rec.path);
      var bytes = b64ToBytes(result.data);
      return bytes.slice(rec.offset, rec.offset + rec.size);
    }
    file.text = function () {
      return Promise.resolve().then(function () {
        return utf8Decode(readBytes(), false, false, false).text;
      });
    };
    file.arrayBuffer = function () {
      return Promise.resolve().then(function () {
        return bufferFromBytes(readBytes());
      });
    };
    file.bytes = function () {
      return Promise.resolve().then(function () {
        return new Uint8ArrayCtor(readBytes());
      });
    };
    file.json = function () {
      return file.text().then(function (text) {
        return JSON.parse(text);
      });
    };
    file.stream = function () {
      var bytes = null;
      var sent = false;
      return new ReadableStream({
        pull: function (controller) {
          if (!sent) {
            sent = true;
            bytes = readBytes();
            if (bytes.length)
              controller.enqueue(new Uint8ArrayCtor(bytes));
          }
          controller.close();
        }
      });
    };
    file.slice = function (start, end, contentType) {
      var from = start === undefined ? 0
        : clampIndex(toIntegerOrInfinity(start), rec.size);
      var to = end === undefined ? rec.size
        : clampIndex(toIntegerOrInfinity(end), rec.size);
      return makeBunFile(rec.path, {
        type: contentType !== undefined ? contentType : rec.type,
        _offset: rec.offset + from,
        _size: Math.max(0, to - from)
      });
    };
    file.exists = function () {
      return Promise.resolve(
        statSyncInternal(rec.path, true) !== null);
    };
    file.writer = function (writerOptions) {
      return makeFileSink(rec.path, writerOptions);
    };
    return file;
  }
  function makeFileSink(path, options) {
    options = options || {};
    var fd = null;
    function ensureFd() {
      if (fd === null)
        fd = fsOpenSync(path, options.append ? "a" : "w", 0o666);
      return fd;
    }
    var sink = {
      write: function (data) {
        var bytes = bytesOfInput(data, "sink.write");
        var result = nodeHostJson(9040, ensureFd(),
          bytesToB64(bytes), "-1");
        throwIfError(result, "write", path);
        return result.bytes;
      },
      flush: function () { return Promise.resolve(0); },
      end: function (data) {
        if (data !== undefined) sink.write(data);
        if (fd !== null) {
          fsCloseSync(fd);
          fd = null;
        }
        return Promise.resolve(0);
      },
      ref: function () {},
      unref: function () {}
    };
    return sink;
  }
  function bunFile(pathOrFd, options) {
    if (typeof pathOrFd === "number")
      throw rt5NotSupported("Bun.file(fd)");
    return makeBunFile(fsPathArg(pathOrFd), options);
  }
  function resolveWriteBytes(data) {
    if (bunFileBrand.has(data)) return data.bytes();
    if (blobBrand.has(data))
      return Promise.resolve(blobBrand.get(data).bytes.slice());
    if (responseBrand.has(data) || requestBrand.has(data))
      return data.arrayBuffer().then(function (buffer) {
        return toBytes(buffer, "Bun.write data");
      });
    if (readableBrand.has(data)) {
      var reader = data.getReader();
      var chunks = [];
      return (function pump() {
        return reader.read().then(function (result) {
          if (result.done) {
            var all = [];
            chunks.forEach(function (chunk) {
              all = all.concat(toBytes(chunk, "stream chunk"));
            });
            return all;
          }
          chunks.push(result.value);
          return pump();
        });
      })();
    }
    return Promise.resolve(bytesOfInput(data, "Bun.write data"));
  }
  function bunWrite(destination, data, options) {
    options = options || {};
    return resolveWriteBytes(data).then(function (bytes) {
      if (typeof destination === "number") {
        var written = host(9012, destination,
                           bytesToB64(bytes), "");
        if (written < 0) throw nodeError(-written, "write");
        return written;
      }
      if (destination && destination._rt5Fd !== undefined) {
        var w2 = host(9012, destination._rt5Fd,
                      bytesToB64(bytes), "");
        if (w2 < 0) throw nodeError(-w2, "write");
        return w2;
      }
      var path = bunFileBrand.has(destination)
        ? bunFileBrand.get(destination).path
        : resolveFsPath(destination);
      if (options.createPath)
        fsMkdirSync(pathModule.dirname(path), { recursive: true });
      var result = nodeHostJson(9022, 0 | (0o666 << 4),
        b64OfString(path), bytesToB64(bytes));
      throwIfError(result, "writeFile", path);
      return result.bytes;
    });
  }
  function makeStdioSink(fd) {
    var sink = Object.create(blobProto);
    blobBrand.set(sink, { bytes: [], type: "",
                          name: undefined,
                          lastModified: undefined });
    sink._rt5Fd = fd;
    sink.write = function (data) {
      var bytes = bytesOfInput(data, "write");
      var written = host(9012, fd, bytesToB64(bytes), "");
      if (written < 0) throw nodeError(-written, "write");
      return written;
    };
    sink.writer = function () {
      return {
        write: sink.write,
        flush: function () { return Promise.resolve(0); },
        end: function () { return Promise.resolve(0); },
        ref: function () {}, unref: function () {}
      };
    };
    sink.flush = function () { return Promise.resolve(0); };
    return sink;
  }
  // Bun.stdin: a Blob-shaped readable over fd 0. Reads drain
  // the host stdin poll; a pending read is ref'd work.
  var stdinBuffer = [];
  var stdinBufferEnded = false;
  var stdinReadWaiters = [];
  function stdinPumpOnce() {
    if (stdinBufferEnded) return false;
    var result = nodeHostJson(9013, 4096, "", "");
    if (result.data !== undefined) {
      var bytes = b64ToBytes(result.data);
      if (bytes.length) {
        stdinBuffer = stdinBuffer.concat(bytes);
        return true;
      }
      return false;
    }
    if (result.eof || result.error) {
      stdinBufferEnded = true;
      return true;
    }
    return false;
  }
  function stdinReadAll() {
    return new Promise(function (resolve) {
      rt5RefdExtra++;
      rt5UpdateKeepAlive();
      (function check() {
        var progressed = stdinPumpOnce();
        if (stdinBufferEnded) {
          rt5RefdExtra--;
          rt5UpdateKeepAlive();
          var bytes = stdinBuffer.slice();
          resolve(bytes);
          return;
        }
        if (!progressed) {
          // Poll again next macrotask; keepalive timer holds
          // the loop meanwhile.
          queueTask(check);
        } else {
          queueTask(check);
        }
      })();
    });
  }
  // Resolve once some stdin bytes are buffered or EOF hits
  // (Deno.stdin.read shape; stdinReadAll waits for EOF).
  function stdinWaitSome() {
    return new Promise(function (resolve) {
      if (stdinBuffer.length || stdinBufferEnded) {
        resolve();
        return;
      }
      rt5RefdExtra++;
      rt5UpdateKeepAlive();
      (function check() {
        stdinPumpOnce();
        if (stdinBuffer.length || stdinBufferEnded) {
          rt5RefdExtra--;
          rt5UpdateKeepAlive();
          resolve();
          return;
        }
        queueTask(check);
      })();
    });
  }
  function makeBunStdin() {
    var stdin = Object.create(blobProto);
    blobBrand.set(stdin, { bytes: [], type: "",
                           name: undefined,
                           lastModified: undefined });
    stdin._rt5Fd = 0;
    stdin.text = function () {
      return stdinReadAll().then(function (bytes) {
        return utf8Decode(bytes, false, false, false).text;
      });
    };
    stdin.arrayBuffer = function () {
      return stdinReadAll().then(function (bytes) {
        return bufferFromBytes(bytes);
      });
    };
    stdin.bytes = function () {
      return stdinReadAll().then(function (bytes) {
        return new Uint8ArrayCtor(bytes);
      });
    };
    stdin.stream = function () {
      var sent = false;
      return new ReadableStream({
        pull: function (controller) {
          if (sent) { controller.close(); return undefined; }
          sent = true;
          return stdinReadAll().then(function (bytes) {
            if (bytes.length)
              controller.enqueue(new Uint8ArrayCtor(bytes));
            controller.close();
          });
        }
      });
    };
    return stdin;
  }

  // ---- Bun.spawn / Bun.spawnSync ----
  function parseSpawnArgs(args, sync) {
    var cmd, options;
    if (Array.isArray(args[0])) {
      cmd = args[0];
      options = args[1] || {};
    } else if (args[0] && typeof args[0] === "object") {
      options = args[0];
      cmd = options.cmd;
    } else {
      throw new TypeError("spawn: expected a command array");
    }
    options = Object.assign({}, options);
    if (sync) {
      if (options.stdout === undefined) options.stdout = "pipe";
      if (options.stderr === undefined) options.stderr = "pipe";
    }
    return { cmd: cmd, options: options };
  }
  function makeBunSubprocess(rec) {
    var proc = {};
    Object.defineProperties(proc, {
      pid: { get: function () { return rec.pid; },
             enumerable: true },
      exitCode: { get: function () {
                    return rec.exited ? rec.code : null; },
                  enumerable: true },
      signalCode: { get: function () { return rec.signal; },
                    enumerable: true },
      killed: { get: function () { return rec.killed; },
                enumerable: true },
      exited: { value: spawnWait(rec), enumerable: true }
    });
    if (rec.stdinMode === 1) {
      proc.stdin = {
        write: function (data) {
          return spawnWriteStdin(rec,
            bytesOfInput(data, "stdin.write"));
        },
        end: function (data) {
          if (data !== undefined)
            spawnWriteStdin(rec, bytesOfInput(data, "stdin.end"));
          spawnCloseStdin(rec);
          return Promise.resolve(0);
        },
        flush: function () { return Promise.resolve(0); },
        ref: function () {}, unref: function () {}
      };
    }
    if (rec.stdoutMode === 1)
      proc.stdout = spawnReadable(rec, "stdout");
    if (rec.stderrMode === 1)
      proc.stderr = spawnReadable(rec, "stderr");
    proc.kill = function (sig) { spawnKill(rec, sig); };
    proc.ref = function () {
      rec.refd = true;
      rt5UpdateKeepAlive();
    };
    proc.unref = function () {
      rec.refd = false;
      rt5UpdateKeepAlive();
    };
    proc.resourceUsage = function () {
      return { maxrss: 0, ru_maxrss: 0 };
    };
    return proc;
  }
  function bunSpawn() {
    var parsed = parseSpawnArgs([].slice.call(arguments), false);
    var rec = spawnCore(parsed.cmd, parsed.options);
    return makeBunSubprocess(rec);
  }
  function bunSpawnSync() {
    var parsed = parseSpawnArgs([].slice.call(arguments), true);
    var rec = spawnSyncCore(parsed.cmd, parsed.options);
    var result = {
      exitCode: rec.code,
      stdout: makeBuffer(rec.stdoutBytes.slice()),
      stderr: makeBuffer(rec.stderrBytes.slice()),
      success: rec.code === 0,
      resourceUsage: { maxrss: 0, ru_maxrss: 0 },
      pid: rec.pid
    };
    Object.defineProperty(result, "signalCode", {
      value: rec.signal, enumerable: false
    });
    return result;
  }

  // ---- Bun.serve ----
  function bunServe(options) {
    options = options || {};
    var handler = null;
    if (typeof options.fetch === "function") {
      handler = options.fetch;
    } else if (options.routes &&
               typeof options.routes === "object") {
      var routes = options.routes;
      handler = function (request) {
        var pathname = new URL(request.url).pathname;
        var route = routes[pathname];
        if (route === undefined) {
          var keys = Object.keys(routes);
          for (var i = 0; i < keys.length; i++) {
            if (keys[i].endsWith("/*") &&
                pathname.startsWith(keys[i].slice(0, -1))) {
              route = routes[keys[i]];
              break;
            }
          }
        }
        if (route === undefined)
          return new Response("404 Not Found", { status: 404 });
        if (responseBrand.has(route)) return route.clone();
        if (typeof route === "function") return route(request);
        if (route && typeof route === "object") {
          var methodHandler = route[request.method];
          if (typeof methodHandler === "function")
            return methodHandler(request);
          if (responseBrand.has(methodHandler))
            return methodHandler.clone();
          return new Response("405 Method Not Allowed",
                              { status: 405 });
        }
        return new Response("404 Not Found", { status: 404 });
      };
    } else {
      throw new Error("Bun.serve() needs either a routes object " +
                      "or a fetch handler");
    }
    if (options.tls || options.keyFile || options.certFile)
      throw rt5NotSupported("Bun.serve TLS");
    var rec = serveCore(options, handler, "bun");
    var server = {};
    Object.defineProperties(server, {
      port: { get: function () { return rec.port; },
              enumerable: true },
      hostname: { get: function () { return rec.hostname; },
                  enumerable: true },
      url: { get: function () {
               var hostForUrl = rec.hostname === "0.0.0.0" ||
                   rec.hostname === "::"
                 ? "127.0.0.1" : rec.hostname;
               return new URL("http://" + hostForUrl + ":" +
                              rec.port + "/");
             }, enumerable: true },
      pendingRequests: {
        get: function () { return rec.pendingRequests; },
        enumerable: true },
      pendingWebSockets: { value: 0, enumerable: true },
      development: { value: !!options.development,
                     enumerable: true }
    });
    server.stop = function () {
      serveStop(rec);
      return Promise.resolve();
    };
    server.reload = function (newOptions) {
      if (newOptions && typeof newOptions.fetch === "function")
        rec.handler = newOptions.fetch;
      if (newOptions && typeof newOptions.error === "function")
        rec.onError = newOptions.error;
    };
    server.ref = function () {
      rec.refd = true;
      rt5UpdateKeepAlive();
    };
    server.unref = function () {
      rec.refd = false;
      rt5UpdateKeepAlive();
    };
    server.upgrade = function () {
      throw rt5NotSupported("Bun.serve WebSocket upgrade");
    };
    server.requestIP = function (request) {
      var info = serverRequestInfo.get(request);
      if (!info) return null;
      return {
        address: info.remoteAddr.hostname,
        family: info.remoteAddr.hostname.indexOf(":") >= 0
          ? "IPv6" : "IPv4",
        port: info.remoteAddr.port
      };
    };
    server.publish = rt5Stub("Bun.serve publish (WebSocket pub/sub)");
    server.subscriberCount =
      rt5Stub("Bun.serve subscriberCount (WebSocket pub/sub)");
    return server;
  }

  // ---- Bun.$ shell ----
  // Backed by /bin/sh -c with shell-quoted interpolations, not
  // Bun's own shell grammar (documented partial: Bun-specific
  // syntax/builtins differ, POSIX sh syntax works).
  function shellQuote(value) {
    if (Array.isArray(value))
      return value.map(shellQuote).join(" ");
    if (value && typeof value === "object" &&
        typeof value.raw === "string")
      return value.raw;
    return "'" + String(value).replace(/'/g, "'\\''") + "'";
  }
  function makeShell(defaults) {
    defaults = defaults || {};
    function shell(strings) {
      var values = [].slice.call(arguments, 1);
      var command;
      if (Array.isArray(strings) && strings.raw) {
        command = "";
        for (var i = 0; i < strings.length; i++) {
          command += strings[i];
          if (i < values.length) command += shellQuote(values[i]);
        }
      } else {
        command = String(strings);
      }
      var state = {
        quiet: false,
        throws: defaults.throws !== false,
        cwd: defaults.cwd,
        env: defaults.env
      };
      var promise = null;
      function run() {
        if (!promise) {
          promise = new Promise(function (resolve, reject) {
            var rec;
            try {
              rec = spawnCore(["/bin/sh", "-c", command], {
                stdin: "ignore", stdout: "pipe", stderr: "pipe",
                cwd: state.cwd,
                env: state.env
                  ? Object.assign({}, processEnvSnapshot(),
                                  state.env)
                  : undefined
              });
            } catch (e) {
              reject(e);
              return;
            }
            spawnWait(rec).then(function () {
              var output = makeShellOutput(rec);
              if (!state.quiet && output.stdout.length)
                host(9012, 1, bytesToB64(
                  bufferBytes(output.stdout)), "");
              if (!state.quiet && output.stderr.length)
                host(9012, 2, bytesToB64(
                  bufferBytes(output.stderr)), "");
              if (state.throws && rec.code !== 0) {
                var err = new Error(
                  "Failed with exit code " + rec.code);
                err.name = "ShellError";
                err.exitCode = rec.code;
                err.stdout = output.stdout;
                err.stderr = output.stderr;
                reject(err);
              } else {
                resolve(output);
              }
            });
          });
        }
        return promise;
      }
      var shellPromise = {
        then: function (onFulfilled, onRejected) {
          return run().then(onFulfilled, onRejected);
        },
        catch: function (onRejected) {
          return run().catch(onRejected);
        },
        finally: function (onFinally) {
          return run().finally(onFinally);
        },
        text: function () {
          state.quiet = true;
          return run().then(function (output) {
            return output.stdout.toString();
          });
        },
        json: function () {
          state.quiet = true;
          return run().then(function (output) {
            return JSON.parse(output.stdout.toString());
          });
        },
        blob: function () {
          state.quiet = true;
          return run().then(function (output) {
            return new Blob([output.stdout]);
          });
        },
        arrayBuffer: function () {
          state.quiet = true;
          return run().then(function (output) {
            return bufferFromBytes(bufferBytes(output.stdout));
          });
        },
        lines: function () {
          state.quiet = true;
          return run().then(function (output) {
            return output.stdout.toString().split("\n");
          });
        },
        quiet: function () {
          state.quiet = true;
          return shellPromise;
        },
        nothrow: function () {
          state.throws = false;
          return shellPromise;
        },
        throws: function (value) {
          state.throws = value !== false;
          return shellPromise;
        },
        cwd: function (dir) {
          state.cwd = String(dir);
          return shellPromise;
        },
        env: function (env) {
          state.env = env;
          return shellPromise;
        }
      };
      return shellPromise;
    }
    shell.env = function (env) {
      return makeShell(Object.assign({}, defaults, { env: env }));
    };
    shell.cwd = function (dir) {
      return makeShell(Object.assign({}, defaults,
                                     { cwd: String(dir) }));
    };
    shell.throws = function (value) {
      return makeShell(Object.assign({}, defaults,
                                     { throws: value !== false }));
    };
    shell.escape = function (value) {
      return shellQuote(value).slice(1, -1);
    };
    return shell;
  }
  function makeShellOutput(rec) {
    var output = {
      stdout: makeBuffer(rec.stdoutBytes.slice()),
      stderr: makeBuffer(rec.stderrBytes.slice()),
      exitCode: rec.code
    };
    Object.defineProperties(output, {
      text: { value: function () {
        return Promise.resolve(output.stdout.toString());
      } },
      json: { value: function () {
        return Promise.resolve(
          JSON.parse(output.stdout.toString()));
      } },
      blob: { value: function () {
        return Promise.resolve(new Blob([output.stdout]));
      } },
      arrayBuffer: { value: function () {
        return Promise.resolve(
          bufferFromBytes(bufferBytes(output.stdout)));
      } }
    });
    return output;
  }
  function processEnvSnapshot() {
    var snapshot = {};
    Object.keys(envStore).forEach(function (key) {
      snapshot[key] = envStore[key];
    });
    return snapshot;
  }

  // ---- Bun.Transpiler (shape stub, honest) ----
  // scan/scanImports do a real regex pass. transformSync is
  // identity for plain JS loaders (Bun also reformats -- the
  // output code is equivalent, not byte-identical) and throws
  // NotSupported for TS/TSX/JSX instead of pretending to strip
  // types it cannot parse.
  function scanImportsOf(code) {
    var imports = [];
    var seen = {};
    function add(kind, path) {
      var key = kind + ":" + path;
      if (seen[key]) return;
      seen[key] = true;
      imports.push({ kind: kind, path: path });
    }
    var match;
    var importRe = /(?:^|[;\n])\s*import\s+(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
    while ((match = importRe.exec(code)) !== null)
      add("import-statement", match[1]);
    var exportFromRe = /(?:^|[;\n])\s*export\s+[^'"]*?\sfrom\s*['"]([^'"]+)['"]/g;
    while ((match = exportFromRe.exec(code)) !== null)
      add("export-from", match[1]);
    var dynamicRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((match = dynamicRe.exec(code)) !== null)
      add("dynamic-import", match[1]);
    var requireRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((match = requireRe.exec(code)) !== null)
      add("require-call", match[1]);
    return imports;
  }
  function scanExportsOf(code) {
    var exportsList = [];
    var match;
    var declRe = /(?:^|[;\n])\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
    while ((match = declRe.exec(code)) !== null)
      exportsList.push(match[1]);
    var listRe = /(?:^|[;\n])\s*export\s*\{([^}]*)\}/g;
    while ((match = listRe.exec(code)) !== null) {
      match[1].split(",").forEach(function (part) {
        var name = part.trim().split(/\s+as\s+/).pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) exportsList.push(name);
      });
    }
    if (/(?:^|[;\n])\s*export\s+default\b/.test(code) &&
        exportsList.indexOf("default") < 0)
      exportsList.push("default");
    return exportsList;
  }
  function Transpiler(options) {
    requireNew(this, Transpiler, "Transpiler");
    this._loader = options && options.loader
      ? String(options.loader) : "js";
    this._options = options || {};
  }
  var transpilerProto = {};
  defMethod(transpilerProto, "scan", function (code) {
    code = String(code);
    return { exports: scanExportsOf(code),
             imports: scanImportsOf(code) };
  });
  defMethod(transpilerProto, "scanImports", function (code) {
    return scanImportsOf(String(code));
  });
  defMethod(transpilerProto, "transformSync",
    function (code, loader) {
      var effective = loader !== undefined
        ? String(loader) : this._loader;
      if (effective === "js" || effective === "mjs" ||
          effective === "cjs")
        return String(code);
      throw rt5NotSupported(
        "Bun.Transpiler transform for loader \"" + effective + "\"");
    });
  defMethod(transpilerProto, "transform", function (code, loader) {
    var self = this;
    return Promise.resolve().then(function () {
      return { code: self.transformSync(code, loader), logs: [] };
    });
  });
  iface("Transpiler", Transpiler, transpilerProto);

  // ---- Bun namespace ----
  function bunWhich(cmd) {
    cmd = String(cmd);
    if (cmd.indexOf("/") >= 0)
      return statSyncInternal(pathModule.resolve(cmd), true)
        ? pathModule.resolve(cmd) : null;
    var pathEnv = envStore.PATH || "/bin:/usr/bin";
    var dirs = pathEnv.split(":");
    for (var i = 0; i < dirs.length; i++) {
      var candidate = pathModule.join(dirs[i] || ".", cmd);
      var result = host(9031, 1, b64OfString(candidate), "");
      if (result === 0) return candidate;
    }
    return null;
  }
  var bunObj = {
    version: VERSION,
    revision: "tok-js-" + VERSION,
    argv: processObj.argv.slice(),
    main: scriptPath || pathModule.join(processObj.cwd(), "[eval]"),
    env: processEnv,
    file: bunFile,
    write: bunWrite,
    serve: bunServe,
    spawn: bunSpawn,
    spawnSync: bunSpawnSync,
    sleep: function (ms) {
      var delay = ms instanceof Date
        ? Math.max(0, ms.getTime() - Date.now()) : Number(ms);
      return new Promise(function (resolve) {
        setTimeoutFn(resolve, delay);
      });
    },
    sleepSync: function (ms) { sleepMs(Number(ms) || 0); },
    hash: bunHash,
    CryptoHasher: CryptoHasher,
    MD5: makeHasherClass("MD5", "md5"),
    SHA1: makeHasherClass("SHA1", "sha1"),
    SHA224: makeHasherClass("SHA224", "sha224"),
    SHA256: makeHasherClass("SHA256", "sha256"),
    SHA384: makeHasherClass("SHA384", "sha384"),
    SHA512: makeHasherClass("SHA512", "sha512"),
    SHA512_256: makeHasherClass("SHA512_256", "sha512-256"),
    password: bunPassword,
    Transpiler: Transpiler,
    stdin: makeBunStdin(),
    stdout: makeStdioSink(1),
    stderr: makeStdioSink(2),
    which: bunWhich,
    nanoseconds: function () { return host(9014, 0); },
    inspect: function (value) { return inspect(value, 2); },
    deepEquals: function (a, b) { return deepStrictEqual(a, b); },
    escapeHTML: function (value) {
      return String(value)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
        .replace(/'/g, "&#x27;");
    },
    fileURLToPath: fileURLToPath,
    pathToFileURL: pathToFileURL,
    gc: function () { return 0; },
    isMainThread: true,
    enableANSIColors: false,
    // Honest stubs: present, throwing, never silent.
    build: rt5Stub("Bun.build"),
    connect: rt5Stub("Bun.connect"),
    listen: rt5Stub("Bun.listen"),
    plugin: rt5Stub("Bun.plugin"),
    udpSocket: rt5Stub("Bun.udpSocket"),
    mmap: rt5Stub("Bun.mmap"),
    embeddedFiles: [],
    resolveSync: function (specifier, parent) {
      var resolved = resolveRequest(String(specifier),
        parent ? String(parent) : processObj.cwd(),
        IMPORT_CONDITIONS);
      if (resolved.builtin) return resolved.builtin;
      return resolved.filename;
    }
  };
  bunObj.$ = makeShell({});

  // ---- Deno.errors ----
  var DENO_ERROR_NAMES = [
    "AddrInUse", "AddrNotAvailable", "AlreadyExists",
    "BadResource", "BrokenPipe", "Busy", "ConnectionAborted",
    "ConnectionRefused", "ConnectionReset", "FilesystemLoop",
    "Http", "Interrupted", "InvalidData", "IsADirectory",
    "NetworkUnreachable", "NotADirectory", "NotCapable",
    "NotConnected", "NotFound", "NotSupported",
    "PermissionDenied", "TimedOut", "UnexpectedEof",
    "WouldBlock", "WriteZero"
  ];
  var denoErrors = {};
  DENO_ERROR_NAMES.forEach(function (name) {
    function DenoError(message) {
      var self = this instanceof DenoError
        ? this : Object.create(DenoError.prototype);
      Object.defineProperty(self, "message", {
        value: message === undefined ? "" : String(message),
        writable: true, configurable: true
      });
      Object.defineProperty(self, "name", {
        value: name, writable: true, configurable: true
      });
      return self;
    }
    var proto = Object.create(Error.prototype);
    Object.defineProperty(proto, "name",
      { value: name, configurable: true });
    Object.defineProperty(proto, "constructor",
      { value: DenoError, writable: true, configurable: true });
    DenoError.prototype = proto;
    try {
      Object.defineProperty(DenoError, "name",
        { value: name, configurable: true });
    } catch (e) {}
    denoErrors[name] = DenoError;
  });
  var ERRNO_TO_DENO = {
    EPERM: "PermissionDenied", EACCES: "PermissionDenied",
    ENOENT: "NotFound", EINTR: "Interrupted", EIO: "InvalidData",
    EBADF: "BadResource", EAGAIN: "WouldBlock",
    ENOMEM: "InvalidData", EEXIST: "AlreadyExists",
    ENOTDIR: "NotADirectory", EISDIR: "IsADirectory",
    EINVAL: "InvalidData", EPIPE: "BrokenPipe",
    ELOOP: "FilesystemLoop", ENOTEMPTY: "Busy",
    ETIMEDOUT: "TimedOut", ECONNREFUSED: "ConnectionRefused",
    ECONNRESET: "ConnectionReset", ECONNABORTED: "ConnectionAborted",
    EADDRINUSE: "AddrInUse", EADDRNOTAVAIL: "AddrNotAvailable",
    ENETUNREACH: "NetworkUnreachable", ENOTSUP: "NotSupported",
    EFBIG: "InvalidData", ENOSPC: "InvalidData"
  };
  var ERRNO_MESSAGES = {
    1: "Operation not permitted", 2: "No such file or directory",
    4: "Interrupted system call", 5: "Input/output error",
    9: "Bad file descriptor", 11: "Resource temporarily unavailable",
    13: "Permission denied", 17: "File exists",
    20: "Not a directory", 21: "Is a directory",
    22: "Invalid argument", 28: "No space left on device",
    32: "Broken pipe", 36: "File name too long",
    39: "Directory not empty", 40: "Too many levels of symbolic links",
    95: "Operation not supported", 98: "Address already in use",
    99: "Cannot assign requested address",
    110: "Connection timed out", 111: "Connection refused"
  };
  // Convert a Node-shaped error (code/errno) to the Deno error
  // class with Deno's message shape:
  // "No such file or directory (os error 2): readfile '/path'"
  function denoErrorFrom(error, op, path) {
    if (!error || !error.code) return error;
    var className = ERRNO_TO_DENO[error.code] || "InvalidData";
    var errno = error.errno ? -error.errno : 0;
    var message = (ERRNO_MESSAGES[errno] || error.code) +
      " (os error " + errno + ")";
    if (op) message += ": " + op;
    if (path !== undefined && path !== null)
      message += " '" + path + "'";
    var out = new denoErrors[className](message);
    out.code = error.code;
    return out;
  }
  function denoSync(op, path, fn) {
    try {
      return fn();
    } catch (e) {
      throw denoErrorFrom(e, op, path);
    }
  }
  function denoAsync(op, path, fn) {
    return new Promise(function (resolve, reject) {
      var result, error = null;
      try { result = fn(); }
      catch (e) { error = e; }
      queueTask(function () {
        if (error) reject(denoErrorFrom(error, op, path));
        else resolve(result);
      });
    });
  }

  // ---- Deno fs ----
  function denoPathArg(path) {
    if (typeof path === "string") return path;
    if (path instanceof URL) return fileURLToPath(path);
    throw new TypeError("path: expected string or URL");
  }
  function denoFileInfo(stat) {
    return {
      isFile: stat.isFile(),
      isDirectory: stat.isDirectory(),
      isSymlink: stat.isSymbolicLink(),
      size: stat.size,
      mtime: stat.mtime, atime: stat.atime,
      birthtime: stat.birthtime, ctime: stat.ctime,
      dev: stat.dev, ino: stat.ino, mode: stat.mode,
      nlink: stat.nlink, uid: stat.uid, gid: stat.gid,
      rdev: stat.rdev, blksize: stat.blksize,
      blocks: stat.blocks,
      isBlockDevice: stat.isBlockDevice(),
      isCharDevice: stat.isCharacterDevice(),
      isFifo: stat.isFIFO(),
      isSocket: stat.isSocket()
    };
  }
  function denoReadFileSync(path) {
    var resolved = resolveFsPath(denoPathArg(path));
    var result = nodeHostJson(9021, 0, b64OfString(resolved), "");
    throwIfError(result, "open", path);
    return new Uint8ArrayCtor(b64ToBytes(result.data));
  }
  function denoWriteFileSync(path, data, options) {
    options = options || {};
    var bytes = bytesOfInput(data, "writeFile data");
    var flag = "w";
    if (options.append) flag = options.create === false ? "a" : "a";
    if (options.createNew) flag = "wx";
    if (options.create === false && !options.append) flag = "r+";
    fsWriteFileSync(denoPathArg(path), makeBuffer(bytes), {
      flag: flag,
      mode: options.mode !== undefined ? options.mode : 0o666
    });
  }
  function denoMkdirSync(path, options) {
    options = options || {};
    fsMkdirSync(denoPathArg(path), {
      recursive: !!options.recursive,
      mode: options.mode !== undefined ? options.mode : 0o777
    });
  }
  function denoRemoveSync(path, options) {
    options = options || {};
    fsRmSync(denoPathArg(path), {
      recursive: !!options.recursive, force: false
    });
  }
  function denoReadDirSync(path) {
    var resolved = resolveFsPath(denoPathArg(path));
    var result = nodeHostJson(9023, 0, b64OfString(resolved), "");
    throwIfError(result, "scandir", path);
    return result.entries.map(function (entry) {
      var kind = entry[1];
      return {
        name: stringOfB64(entry[0]),
        isFile: kind === 1,
        isDirectory: kind === 2,
        isSymlink: kind === 3
      };
    });
  }
  function denoStatSync(path, follow) {
    return denoFileInfo(fsStatSync(denoPathArg(path), follow,
                                   "stat"));
  }
  // FsFile over a host fd (Deno.open/create + stdio).
  var fsFileBrand = new WeakMap();
  function FsFile() {
    throw new TypeError("FsFile: illegal constructor");
  }
  var fsFileProto = {};
  function makeFsFile(fd, path, isStdio) {
    var file = Object.create(fsFileProto);
    fsFileBrand.set(file, {
      fd: fd, path: path || null, stdio: !!isStdio, closed: false
    });
    if (isStdio) file.rid = fd;
    return file;
  }
  function fsFileRec(self, what) {
    var rec = fsFileBrand.get(self);
    if (!rec) throw new TypeError(what + ": illegal invocation");
    if (rec.closed)
      throw new denoErrors.BadResource("Bad resource ID");
    return rec;
  }
  defMethod(fsFileProto, "readSync", function (buffer) {
    var rec = fsFileRec(this, "FsFile.readSync");
    if (rec.stdio && rec.fd === 0) {
      // Drain what the host poll gives us right now; a blocking
      // read would need the loop (read() below is the async one).
      if (!stdinBuffer.length && !stdinBufferEnded) stdinPumpOnce();
      if (!stdinBuffer.length)
        return stdinBufferEnded ? null : 0;
      var take = Math.min(buffer.length, stdinBuffer.length);
      for (var i = 0; i < take; i++) buffer[i] = stdinBuffer[i];
      stdinBuffer = stdinBuffer.slice(take);
      return take;
    }
    var result = nodeHostJson(9039, rec.fd, "",
      JSON.stringify([buffer.length, -1]));
    throwIfError(result, "read");
    var bytes = b64ToBytes(result.data);
    for (var j = 0; j < bytes.length; j++) buffer[j] = bytes[j];
    return bytes.length === 0 ? null : bytes.length;
  });
  defMethod(fsFileProto, "read", function (buffer) {
    var self = this;
    var rec = fsFileRec(this, "FsFile.read");
    if (rec.stdio && rec.fd === 0) {
      return stdinWaitSome().then(function () {
        if (!stdinBuffer.length) return null;
        var take = Math.min(buffer.length, stdinBuffer.length);
        for (var i = 0; i < take; i++) buffer[i] = stdinBuffer[i];
        stdinBuffer = stdinBuffer.slice(take);
        return take;
      });
    }
    return denoAsync("read", rec.path, function () {
      return self.readSync(buffer);
    });
  });
  defMethod(fsFileProto, "writeSync", function (data) {
    var rec = fsFileRec(this, "FsFile.writeSync");
    var bytes = bytesOfInput(data, "write data");
    if (rec.stdio) {
      var written = host(9012, rec.fd, bytesToB64(bytes), "");
      if (written < 0) throw nodeError(-written, "write");
      return written;
    }
    var result = nodeHostJson(9040, rec.fd, bytesToB64(bytes), "-1");
    throwIfError(result, "write", rec.path);
    return result.bytes;
  });
  defMethod(fsFileProto, "write", function (data) {
    var self = this;
    return denoAsync("write", null, function () {
      return self.writeSync(data);
    });
  });
  defMethod(fsFileProto, "statSync", function () {
    var rec = fsFileRec(this, "FsFile.statSync");
    var result = nodeHostJson(9042, rec.fd, "", "");
    throwIfError(result, "fstat", rec.path);
    return denoFileInfo(new Stats(result));
  });
  defMethod(fsFileProto, "stat", function () {
    var self = this;
    return denoAsync("stat", null, function () {
      return self.statSync();
    });
  });
  defMethod(fsFileProto, "truncateSync", function (len) {
    var rec = fsFileRec(this, "FsFile.truncateSync");
    var result = nodeHostJson(9044, rec.fd, "",
      String(len === undefined ? 0 : len | 0));
    throwIfError(result, "ftruncate", rec.path);
  });
  defMethod(fsFileProto, "truncate", function (len) {
    var self = this;
    return denoAsync("truncate", null, function () {
      self.truncateSync(len);
    });
  });
  defMethod(fsFileProto, "seekSync", function (offset, whence) {
    var rec = fsFileRec(this, "FsFile.seekSync");
    var r = host(9084, rec.fd, String(offset | 0),
                 String(whence | 0));
    if (r < 0) throw nodeError(-r, "lseek", rec.path);
    return r;
  });
  defMethod(fsFileProto, "seek", function (offset, whence) {
    var self = this;
    return denoAsync("seek", null, function () {
      return self.seekSync(offset, whence);
    });
  });
  defMethod(fsFileProto, "syncSync", function () {
    var rec = fsFileRec(this, "FsFile.syncSync");
    var result = nodeHostJson(9043, rec.fd * 2, "", "");
    throwIfError(result, "fsync", rec.path);
  });
  defMethod(fsFileProto, "sync", function () {
    var self = this;
    return denoAsync("sync", null, function () { self.syncSync(); });
  });
  defMethod(fsFileProto, "close", function () {
    var rec = fsFileBrand.get(this);
    if (!rec || rec.closed) return;
    rec.closed = true;
    if (!rec.stdio) {
      try { fsCloseSync(rec.fd); } catch (e) {}
    }
  });
  defGetter(fsFileProto, "readable", function () {
    var self = this;
    var rec = fsFileRec(this, "FsFile.readable");
    if (rec.stdio && rec.fd === 0) return makeBunStdin().stream();
    var done = false;
    return new ReadableStream({
      pull: function (controller) {
        if (done) { controller.close(); return undefined; }
        var buffer = new Uint8ArrayCtor(65536);
        return self.read(buffer).then(function (n) {
          if (n === null) {
            done = true;
            controller.close();
          } else {
            controller.enqueue(buffer.slice(0, n));
          }
        });
      }
    });
  });
  defGetter(fsFileProto, "writable", function () {
    var self = this;
    fsFileRec(this, "FsFile.writable");
    return new WritableStream({
      write: function (chunk) {
        return self.write(bytesOfInput(chunk, "writable chunk"));
      }
    });
  });
  defMethod(fsFileProto, "isTerminal", function () {
    var rec = fsFileRec(this, "FsFile.isTerminal");
    return !!(nodeInfo.isTTY && nodeInfo.isTTY[rec.fd]);
  });
  iface("FsFile", FsFile, fsFileProto);
  function denoOpenSync(path, options) {
    options = options || {};
    var flags;
    if (options.createNew) flags = "wx";
    else if (options.append) flags = options.read ? "a+" : "a";
    else if (options.truncate) flags = options.read ? "w+" : "w";
    else if (options.write) flags = options.read ? "r+" : "w";
    else flags = "r";
    if (options.create && flags === "r") flags = "w";
    var fd = fsOpenSync(denoPathArg(path), flags,
      options.mode !== undefined ? options.mode : 0o666);
    return makeFsFile(fd, denoPathArg(path), false);
  }

  // ---- Deno.permissions ----
  // Honest bound: this is a local runtime with full OS powers
  // and no sandbox, so every permission is already granted and
  // revoke() cannot drop it. Reported as granted, documented
  // in RUNTIME-COMPAT.md -- not a faked permission model.
  var PERMISSION_NAMES = ["read", "write", "net", "env", "run",
                          "ffi", "sys", "import"];
  var permissionStatusBrand = new WeakMap();
  function PermissionStatus() {
    throw new TypeError("PermissionStatus: illegal constructor");
  }
  var permissionStatusProto = Object.create(eventTargetProto);
  defGetter(permissionStatusProto, "state", function () {
    brand(permissionStatusBrand, this, "PermissionStatus.state");
    return "granted";
  });
  defGetter(permissionStatusProto, "partial", function () {
    brand(permissionStatusBrand, this, "PermissionStatus.partial");
    return false;
  });
  iface("PermissionStatus", PermissionStatus,
        permissionStatusProto);
  defHandlerProp(permissionStatusProto, "onchange", "change");
  function makePermissionStatus() {
    var status = Object.create(permissionStatusProto);
    initEventTarget(status);
    permissionStatusBrand.set(status, true);
    return status;
  }
  function validatePermissionDescriptor(descriptor) {
    if (!descriptor || typeof descriptor !== "object" ||
        typeof descriptor.name !== "string")
      throw new TypeError(
        "Permission descriptor must have a name");
    if (PERMISSION_NAMES.indexOf(descriptor.name) < 0)
      throw new TypeError("The provided value \"" +
        descriptor.name + "\" is not a valid permission name");
  }
  function Permissions() {
    throw new TypeError("Permissions: illegal constructor");
  }
  var permissionsProto = {};
  ["query", "request", "revoke"].forEach(function (name) {
    defMethod(permissionsProto, name, function (descriptor) {
      try {
        validatePermissionDescriptor(descriptor);
      } catch (e) {
        return Promise.reject(e);
      }
      return Promise.resolve(makePermissionStatus());
    });
  });
  defMethod(permissionsProto, "querySync", function (descriptor) {
    validatePermissionDescriptor(descriptor);
    return makePermissionStatus();
  });
  iface("Permissions", Permissions, permissionsProto);
  var denoPermissions = Object.create(permissionsProto);

  // ---- Deno.test registration ----
  // Registration shape only: like `deno run`, registered tests
  // do not execute outside a test runner. There is no tok-js
  // test runner mode in RT5 (documented partial).
  var denoRegisteredTests = [];
  function denoTest(nameOrOptions, maybeFn) {
    var name, fn, options = {};
    if (typeof nameOrOptions === "string") {
      name = nameOrOptions;
      fn = maybeFn;
    } else if (nameOrOptions && typeof nameOrOptions === "object") {
      options = nameOrOptions;
      name = options.name;
      fn = options.fn;
    }
    if (typeof name !== "string" || !name)
      throw new TypeError("Deno.test: name is required");
    if (typeof fn !== "function")
      throw new TypeError("Deno.test: fn must be a function");
    denoRegisteredTests.push({
      name: name, fn: fn,
      ignore: !!options.ignore, only: !!options.only
    });
  }

  // ---- Deno.Command / ChildProcess ----
  var commandBrand = new WeakMap();
  function Command(command, options) {
    requireNew(this, Command, "Command");
    if (typeof command !== "string" || !command)
      throw new TypeError("Deno.Command: command is required");
    commandBrand.set(this, {
      command: command, options: options || {}
    });
  }
  var commandProto = {};
  function commandSpawnArgs(self, forOutput) {
    var rec = brand(commandBrand, self, "Deno.Command");
    var options = rec.options;
    var cmd = [rec.command].concat(
      (options.args || []).map(function (arg) {
        return String(arg);
      }));
    var env;
    if (options.env !== undefined || options.clearEnv) {
      env = options.clearEnv
        ? {} : processEnvSnapshot();
      if (options.env)
        Object.keys(options.env).forEach(function (key) {
          env[key] = String(options.env[key]);
        });
    }
    var spawnOptions = {
      cwd: options.cwd,
      env: env,
      stdin: options.stdin !== undefined ? options.stdin
        : "null",
      stdout: options.stdout !== undefined ? options.stdout
        : (forOutput ? "piped" : "inherit"),
      stderr: options.stderr !== undefined ? options.stderr
        : (forOutput ? "piped" : "inherit"),
      signal: options.signal
    };
    return { cmd: cmd, options: spawnOptions };
  }
  function denoSpawnError(error, command) {
    if (error && error.code === "ENOENT")
      return new denoErrors.NotFound(
        "Failed to spawn '" + command + "': entity not found");
    return denoErrorFrom(error, "spawn", command);
  }
  function commandOutputOf(rec) {
    return {
      code: rec.code,
      success: rec.code === 0,
      signal: rec.signal,
      stdout: new Uint8ArrayCtor(rec.stdoutBytes.slice()),
      stderr: new Uint8ArrayCtor(rec.stderrBytes.slice())
    };
  }
  defMethod(commandProto, "output", function () {
    var args = commandSpawnArgs(this, true);
    var command = brand(commandBrand, this, "Deno.Command").command;
    var rec;
    try {
      rec = spawnCore(args.cmd, args.options);
    } catch (e) {
      return Promise.reject(denoSpawnError(e, command));
    }
    return spawnWait(rec).then(function () {
      return commandOutputOf(rec);
    });
  });
  defMethod(commandProto, "outputSync", function () {
    var args = commandSpawnArgs(this, true);
    var command = brand(commandBrand, this, "Deno.Command").command;
    var rec;
    try {
      rec = spawnSyncCore(args.cmd, args.options);
    } catch (e) {
      throw denoSpawnError(e, command);
    }
    return commandOutputOf(rec);
  });
  defMethod(commandProto, "spawn", function () {
    var args = commandSpawnArgs(this, false);
    var command = brand(commandBrand, this, "Deno.Command").command;
    var rec;
    try {
      rec = spawnCore(args.cmd, args.options);
    } catch (e) {
      throw denoSpawnError(e, command);
    }
    return makeChildProcess(rec);
  });
  iface("Command", Command, commandProto);
  var childProcessBrand = new WeakMap();
  function ChildProcess() {
    throw new TypeError("ChildProcess: illegal constructor");
  }
  var childProcessProto = {};
  function makeChildProcess(rec) {
    var child = Object.create(childProcessProto);
    childProcessBrand.set(child, rec);
    Object.defineProperty(child, "pid", {
      get: function () { return rec.pid; }, enumerable: true
    });
    Object.defineProperty(child, "status", {
      value: spawnWait(rec).then(function () {
        return {
          success: rec.code === 0,
          code: rec.code,
          signal: rec.signal
        };
      }),
      enumerable: true
    });
    if (rec.stdinMode === 1) {
      Object.defineProperty(child, "stdin", {
        value: new WritableStream({
          write: function (chunk) {
            spawnWriteStdin(rec,
              bytesOfInput(chunk, "child stdin chunk"));
          },
          close: function () { spawnCloseStdin(rec); },
          abort: function () { spawnCloseStdin(rec); }
        }),
        enumerable: true
      });
    }
    if (rec.stdoutMode === 1)
      Object.defineProperty(child, "stdout", {
        value: spawnReadable(rec, "stdout"), enumerable: true
      });
    if (rec.stderrMode === 1)
      Object.defineProperty(child, "stderr", {
        value: spawnReadable(rec, "stderr"), enumerable: true
      });
    return child;
  }
  defMethod(childProcessProto, "kill", function (sig) {
    var rec = brand(childProcessBrand, this, "ChildProcess.kill");
    spawnKill(rec, sig === undefined ? "SIGTERM" : sig);
  });
  defMethod(childProcessProto, "output", function () {
    var rec = brand(childProcessBrand, this, "ChildProcess.output");
    return spawnWait(rec).then(function () {
      return commandOutputOf(rec);
    });
  });
  defMethod(childProcessProto, "ref", function () {
    var rec = brand(childProcessBrand, this, "ChildProcess.ref");
    rec.refd = true;
    rt5UpdateKeepAlive();
  });
  defMethod(childProcessProto, "unref", function () {
    var rec = brand(childProcessBrand, this, "ChildProcess.unref");
    rec.refd = false;
    rt5UpdateKeepAlive();
  });
  iface("ChildProcess", ChildProcess, childProcessProto);

  // ---- Deno.serve ----
  function denoServe(optionsOrHandler, maybeHandler) {
    var options = {};
    var handler = null;
    if (typeof optionsOrHandler === "function") {
      handler = optionsOrHandler;
    } else if (optionsOrHandler &&
               typeof optionsOrHandler === "object") {
      options = optionsOrHandler;
      handler = typeof maybeHandler === "function"
        ? maybeHandler : options.handler;
    }
    if (typeof handler !== "function")
      throw new TypeError("Deno.serve: handler is required");
    if (options.cert || options.key)
      throw rt5NotSupported("Deno.serve TLS");
    var rec;
    try {
      rec = serveCore(options, handler, "deno");
    } catch (e) {
      throw denoErrorFrom(e, "listen",
        (options.hostname || "0.0.0.0") + ":" +
        (options.port === undefined ? 8000 : options.port));
    }
    var addr = {
      transport: "tcp",
      hostname: rec.hostname,
      port: rec.port
    };
    if (typeof options.onListen === "function")
      options.onListen(addr);
    else
      consoleObj.log("Listening on http://" +
        (rec.hostname === "0.0.0.0" ? "0.0.0.0" : rec.hostname) +
        ":" + rec.port + "/");
    if (options.signal &&
        typeof options.signal.addEventListener === "function") {
      if (options.signal.aborted) serveStop(rec);
      else options.signal.addEventListener("abort", function () {
        serveStop(rec);
      });
    }
    var server = {
      addr: addr,
      finished: new Promise(function (resolve) {
        if (rec.stopped) resolve();
        else rec.finishedWaiters.push(resolve);
      }),
      shutdown: function () {
        serveStop(rec);
        return Promise.resolve();
      },
      ref: function () {
        rec.refd = true;
        rt5UpdateKeepAlive();
      },
      unref: function () {
        rec.refd = false;
        rt5UpdateKeepAlive();
      }
    };
    return server;
  }

  // ---- Deno namespace ----
  var denoEnv = {
    get: function (key) { return envStore[String(key)]; },
    set: function (key, value) {
      processEnv[String(key)] = String(value);
    },
    delete: function (key) { delete processEnv[String(key)]; },
    has: function (key) {
      return Object.prototype.hasOwnProperty.call(
        envStore, String(key));
    },
    toObject: function () { return processEnvSnapshot(); }
  };
  function denoArch() {
    return processObj.arch === "x64" ? "x86_64"
      : processObj.arch === "arm64" ? "aarch64"
      : processObj.arch;
  }
  var denoObj = {
    args: userArgs.slice(),
    pid: processObj.pid,
    ppid: processObj.ppid,
    // Honest versions: this is tok-js, not Deno/V8/TypeScript.
    version: { deno: VERSION, v8: "0.0.0", typescript: "0.0.0" },
    build: {
      target: denoArch() + "-unknown-" +
        (processObj.platform === "darwin" ? "darwin" : "linux") +
        "-gnu",
      arch: denoArch(),
      os: processObj.platform === "darwin" ? "darwin" : "linux",
      vendor: "unknown",
      env: "gnu",
      standalone: false
    },
    mainModule: scriptPath
      ? pathToFileURL(scriptPath).href
      : "file://" + processObj.cwd() + "/$deno$eval.mts",
    env: denoEnv,
    cwd: function () { return processObj.cwd(); },
    chdir: function (dir) {
      denoSync("chdir", dir, function () {
        processObj.chdir(denoPathArg(dir));
      });
    },
    exit: function (code) { processExit(code); },
    execPath: function () { return execPath; },
    uid: function () { return nodeInfo.uid; },
    gid: function () { return nodeInfo.gid; },
    hostname: function () {
      return infoString(nodeInfo.hostname);
    },
    osRelease: function () {
      return infoString(nodeInfo.release);
    },
    osUptime: function () { return nodeInfo.uptime || 0; },
    loadavg: function () {
      return (nodeInfo.loadavg || [0, 0, 0]).slice();
    },
    memoryUsage: function () { return processObj.memoryUsage(); },
    cpuUsage: function () { return processObj.cpuUsage(); },
    systemMemoryInfo: function () {
      return {
        total: nodeInfo.totalmem || 0,
        free: nodeInfo.freemem || 0,
        available: nodeInfo.freemem || 0,
        buffers: 0, cached: 0, swapTotal: 0, swapFree: 0
      };
    },
    consoleSize: function () {
      return { columns: nodeInfo.columns || 80,
               rows: nodeInfo.rows || 24 };
    },
    isatty: function (rid) {
      return !!(nodeInfo.isTTY && nodeInfo.isTTY[rid]);
    },
    noColor: !!envStore.NO_COLOR,
    umask: function (mask) { return processObj.umask(mask); },
    inspect: function (value) { return inspect(value, 2); },
    errors: denoErrors,
    permissions: denoPermissions,
    PermissionStatus: PermissionStatus,
    Permissions: Permissions,
    test: denoTest,
    Command: Command,
    ChildProcess: ChildProcess,
    FsFile: FsFile,
    SeekMode: { Start: 0, Current: 1, End: 2,
                0: "Start", 1: "Current", 2: "End" },
    stdin: makeFsFile(0, null, true),
    stdout: makeFsFile(1, null, true),
    stderr: makeFsFile(2, null, true),
    serve: denoServe,
    addSignalListener: function (signal, handler) {
      processObj.on(String(signal), handler);
    },
    removeSignalListener: function (signal, handler) {
      processObj.removeListener(String(signal), handler);
    },
    refTimer: function (timer) {
      var rec = timeoutBrand.get(timer);
      if (rec) rec.refd = true;
    },
    unrefTimer: function (timer) {
      var rec = timeoutBrand.get(timer);
      if (rec) rec.refd = false;
    },
    // fs: sync cores + async wrappers (IO itself is host-sync,
    // completion queued -- same documented shape as RT4 fs).
    readFileSync: function (path) {
      return denoSync("readfile", path, function () {
        return denoReadFileSync(path);
      });
    },
    readFile: function (path) {
      return denoAsync("readfile", path, function () {
        return denoReadFileSync(path);
      });
    },
    readTextFileSync: function (path) {
      return denoSync("readfile", path, function () {
        return utf8Decode(
          Array.from(denoReadFileSync(path)),
          false, false, false).text;
      });
    },
    readTextFile: function (path) {
      return denoAsync("readfile", path, function () {
        return utf8Decode(
          Array.from(denoReadFileSync(path)),
          false, false, false).text;
      });
    },
    writeFileSync: function (path, data, options) {
      denoSync("writefile", path, function () {
        denoWriteFileSync(path, data, options);
      });
    },
    writeFile: function (path, data, options) {
      return denoAsync("writefile", path, function () {
        denoWriteFileSync(path, data, options);
      });
    },
    writeTextFileSync: function (path, data, options) {
      denoSync("writefile", path, function () {
        denoWriteFileSync(path, String(data), options);
      });
    },
    writeTextFile: function (path, data, options) {
      return denoAsync("writefile", path, function () {
        denoWriteFileSync(path, String(data), options);
      });
    },
    mkdirSync: function (path, options) {
      denoSync("mkdir", path, function () {
        denoMkdirSync(path, options);
      });
    },
    mkdir: function (path, options) {
      return denoAsync("mkdir", path, function () {
        denoMkdirSync(path, options);
      });
    },
    removeSync: function (path, options) {
      denoSync("remove", path, function () {
        denoRemoveSync(path, options);
      });
    },
    remove: function (path, options) {
      return denoAsync("remove", path, function () {
        denoRemoveSync(path, options);
      });
    },
    statSync: function (path) {
      return denoSync("stat", path, function () {
        return denoStatSync(path, true);
      });
    },
    stat: function (path) {
      return denoAsync("stat", path, function () {
        return denoStatSync(path, true);
      });
    },
    lstatSync: function (path) {
      return denoSync("lstat", path, function () {
        return denoStatSync(path, false);
      });
    },
    lstat: function (path) {
      return denoAsync("lstat", path, function () {
        return denoStatSync(path, false);
      });
    },
    readDirSync: function (path) {
      var entries = denoSync("readdir", path, function () {
        return denoReadDirSync(path);
      });
      var index = 0;
      var iterator = {
        next: function () {
          return index < entries.length
            ? { value: entries[index++], done: false }
            : { value: undefined, done: true };
        }
      };
      iterator[Symbol.iterator] = function () { return iterator; };
      return iterator;
    },
    readDir: function (path) {
      var entries = null;
      var error = null;
      try {
        entries = denoReadDirSync(path);
      } catch (e) {
        error = denoErrorFrom(e, "readdir", path);
      }
      var index = 0;
      var iterator = {
        next: function () {
          if (error) return Promise.reject(error);
          return Promise.resolve(index < entries.length
            ? { value: entries[index++], done: false }
            : { value: undefined, done: true });
        },
        return: function () {
          return Promise.resolve({ value: undefined, done: true });
        }
      };
      iterator[Symbol.asyncIterator] = function () {
        return iterator;
      };
      return iterator;
    },
    openSync: function (path, options) {
      return denoSync("open", path, function () {
        return denoOpenSync(path, options);
      });
    },
    open: function (path, options) {
      return denoAsync("open", path, function () {
        return denoOpenSync(path, options);
      });
    },
    createSync: function (path) {
      return denoSync("create", path, function () {
        return denoOpenSync(path,
          { write: true, create: true, truncate: true });
      });
    },
    create: function (path) {
      return denoAsync("create", path, function () {
        return denoOpenSync(path,
          { write: true, create: true, truncate: true });
      });
    },
    copyFileSync: function (from, to) {
      denoSync("copyfile", from, function () {
        simpleFsOp(9028, "copyFile", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    copyFile: function (from, to) {
      return denoAsync("copyfile", from, function () {
        simpleFsOp(9028, "copyFile", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    renameSync: function (from, to) {
      denoSync("rename", from, function () {
        simpleFsOp(9027, "rename", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    rename: function (from, to) {
      return denoAsync("rename", from, function () {
        simpleFsOp(9027, "rename", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    truncateSync: function (path, len) {
      denoSync("truncate", path, function () {
        var result = nodeHostJson(9029, len || 0,
          b64OfString(resolveFsPath(denoPathArg(path))), "");
        throwIfError(result, "truncate", path);
      });
    },
    truncate: function (path, len) {
      return denoAsync("truncate", path, function () {
        denoObj.truncateSync(path, len);
      });
    },
    chmodSync: function (path, mode) {
      denoSync("chmod", path, function () {
        var result = nodeHostJson(9030, mode,
          b64OfString(resolveFsPath(denoPathArg(path))), "");
        throwIfError(result, "chmod", path);
      });
    },
    chmod: function (path, mode) {
      return denoAsync("chmod", path, function () {
        denoObj.chmodSync(path, mode);
      });
    },
    utimeSync: function (path, atime, mtime) {
      denoSync("utime", path, function () {
        var toMs = function (value) {
          return value instanceof Date ? value.getTime()
            : Number(value);
        };
        var result = nodeHostJson(9036, 0,
          b64OfString(resolveFsPath(denoPathArg(path))),
          JSON.stringify([toMs(atime), toMs(mtime)]));
        throwIfError(result, "utime", path);
      });
    },
    utime: function (path, atime, mtime) {
      return denoAsync("utime", path, function () {
        denoObj.utimeSync(path, atime, mtime);
      });
    },
    linkSync: function (from, to) {
      denoSync("link", from, function () {
        simpleFsOp(9034, "link", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    link: function (from, to) {
      return denoAsync("link", from, function () {
        simpleFsOp(9034, "link", denoPathArg(from),
                   denoPathArg(to));
      });
    },
    symlinkSync: function (target, path) {
      denoSync("symlink", path, function () {
        // simpleFsOp resolves both sides; symlink targets must
        // stay as written, so call the host directly.
        var result = nodeHostJson(9033, 0,
          b64OfString(String(target)),
          b64OfString(resolveFsPath(denoPathArg(path))));
        throwIfError(result, "symlink", path);
      });
    },
    symlink: function (target, path) {
      return denoAsync("symlink", path, function () {
        denoObj.symlinkSync(target, path);
      });
    },
    readLinkSync: function (path) {
      return denoSync("readlink", path, function () {
        var result = simpleFsOp(9035, "readlink",
                                denoPathArg(path));
        return stringOfB64(result.path);
      });
    },
    readLink: function (path) {
      return denoAsync("readlink", path, function () {
        return denoObj.readLinkSync(path);
      });
    },
    realPathSync: function (path) {
      return denoSync("realpath", path, function () {
        var result = simpleFsOp(9032, "realpath",
                                denoPathArg(path));
        return stringOfB64(result.path);
      });
    },
    realPath: function (path) {
      return denoAsync("realpath", path, function () {
        return denoObj.realPathSync(path);
      });
    },
    makeTempDirSync: function (options) {
      options = options || {};
      return denoSync("mkdtemp", null, function () {
        var dir = options.dir
          ? resolveFsPath(options.dir)
          : infoString(nodeInfo.tmpdir) || "/tmp";
        var prefix = pathModule.join(dir,
          (options.prefix || "") + "deno-");
        var result = nodeHostJson(9037, 0,
          b64OfString(prefix), "");
        throwIfError(result, "mkdtemp");
        return stringOfB64(result.path);
      });
    },
    makeTempDir: function (options) {
      return denoAsync("mkdtemp", null, function () {
        return denoObj.makeTempDirSync(options);
      });
    },
    makeTempFileSync: function (options) {
      options = options || {};
      return denoSync("mkstemp", null, function () {
        var dir = denoObj.makeTempDirSync(options);
        var file = pathModule.join(dir,
          (options.prefix || "") + "file" +
          (options.suffix || ""));
        denoWriteFileSync(file, new Uint8ArrayCtor(0),
                          { createNew: true });
        return file;
      });
    },
    makeTempFile: function (options) {
      return denoAsync("mkstemp", null, function () {
        return denoObj.makeTempFileSync(options);
      });
    },
    // Honest stubs: present, throwing, never silent.
    connect: rt5Stub("Deno.connect"),
    connectTls: rt5Stub("Deno.connectTls"),
    listen: rt5Stub("Deno.listen"),
    listenTls: rt5Stub("Deno.listenTls"),
    dlopen: rt5Stub("Deno.dlopen"),
    watchFs: rt5Stub("Deno.watchFs"),
    upgradeWebSocket: rt5Stub("Deno.upgradeWebSocket"),
    createHttpClient: rt5Stub("Deno.createHttpClient"),
    resolveDns: rt5Stub("Deno.resolveDns"),
    bench: rt5Stub("Deno.bench"),
    lint: rt5Stub("Deno.lint"),
    run: rt5Stub("Deno.run (legacy; use Deno.Command)"),
    spawn: rt5Stub("Deno.spawn (legacy; use Deno.Command)"),
    spawnAndWait: rt5Stub("Deno.spawnAndWait (legacy)"),
    spawnAndWaitSync: rt5Stub("Deno.spawnAndWaitSync (legacy)"),
    internal: {}
  };

  // ---- install globals (CLI only) ----
  defGlobal("Bun", bunObj, true);
  defGlobal("Deno", denoObj, true);
  // `import { file, serve } from "bun"` / require("bun").
  nodeBuiltins.bun = bunObj;
  if (builtinNames.indexOf("bun") < 0) builtinNames.push("bun");
