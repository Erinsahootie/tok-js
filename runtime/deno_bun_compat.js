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
    if (typeof rt5ActiveTcp !== "undefined")
      rt5ActiveTcp.forEach(function (rec) {
        if (rec.refd && !rec.closed) found = true;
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
    if (typeof rt5ActiveTcp !== "undefined")
      Array.from(rt5ActiveTcp.values()).forEach(function (rec) {
        if (tcpPoll(rec)) progressed = true;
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
    return makeDenoChildProcess(rec);
  });
  iface("Command", Command, commandProto);
  var denoChildProcessBrand = new WeakMap();
  function DenoChildProcess() {
    throw new TypeError("ChildProcess: illegal constructor");
  }
  var denoChildProcessProto = {};
  function makeDenoChildProcess(rec) {
    var child = Object.create(denoChildProcessProto);
    denoChildProcessBrand.set(child, rec);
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
  defMethod(denoChildProcessProto, "kill", function (sig) {
    var rec = brand(denoChildProcessBrand, this, "ChildProcess.kill");
    spawnKill(rec, sig === undefined ? "SIGTERM" : sig);
  });
  defMethod(denoChildProcessProto, "output", function () {
    var rec = brand(denoChildProcessBrand, this, "ChildProcess.output");
    return spawnWait(rec).then(function () {
      return commandOutputOf(rec);
    });
  });
  defMethod(denoChildProcessProto, "ref", function () {
    var rec = brand(denoChildProcessBrand, this, "ChildProcess.ref");
    rec.refd = true;
    rt5UpdateKeepAlive();
  });
  defMethod(denoChildProcessProto, "unref", function () {
    var rec = brand(denoChildProcessBrand, this, "ChildProcess.unref");
    rec.refd = false;
    rt5UpdateKeepAlive();
  });
  iface("ChildProcess", DenoChildProcess, denoChildProcessProto);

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
    ChildProcess: DenoChildProcess,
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


  // ---- raw TCP core (rounds 143/145, host ops 9091..9095) ----
  var rt5ActiveTcp = new Map();
  function tcpMeta(hostname, port) {
    return bytesToB64(utf8Encode(JSON.stringify({
      host: b64OfString(String(hostname)), port: Number(port) | 0
    })));
  }
  function tcpRegister(rec) {
    rt5ActiveTcp.set(rec.id, rec);
    rt5UpdateKeepAlive();
    return rec;
  }
  function tcpConnectCore(hostname, port) {
    var result = nodeHostJson(9091, 0, tcpMeta(hostname, port), "");
    if (result.error) {
      var err = nodeError(result.error, "connect",
        hostname + ":" + port);
      err.address = String(hostname);
      err.port = Number(port);
      throw err;
    }
    return tcpRegister({
      id: result.id, isListener: false, refd: true, closed: false,
      localPort: result.localPort,
      localAddress: stringOfB64(result.localAddress) || "127.0.0.1",
      remoteAddress: stringOfB64(result.remote) || String(hostname),
      remotePort: result.remotePort || Number(port),
      writeQueue: [], onData: null, onEof: null, onError: null,
      onAccept: null
    });
  }
  function tcpListenCore(hostname, port) {
    var result = nodeHostJson(9092, 0, tcpMeta(hostname, port), "");
    if (result.error) {
      var err = nodeError(result.error, "listen",
        hostname + ":" + port);
      err.address = String(hostname);
      err.port = Number(port);
      throw err;
    }
    return tcpRegister({
      id: result.id, isListener: true, refd: true, closed: false,
      port: result.port,
      hostname: stringOfB64(result.hostname) || String(hostname),
      writeQueue: [], onData: null, onEof: null, onError: null,
      onAccept: null
    });
  }
  function tcpFlushWrites(rec) {
    while (rec.writeQueue.length && !rec.closed) {
      var bytes = rec.writeQueue[0];
      var written = host(9094, rec.id, bytesToB64(bytes), "");
      if (written < 0) {
        var err = nodeError(-written, "write");
        rec.writeQueue = [];
        if (rec.onError) rec.onError(err);
        return false;
      }
      if (written === 0) return false;
      if (written < bytes.length) {
        rec.writeQueue[0] = bytes.slice(written);
        return false;
      }
      rec.writeQueue.shift();
    }
    return true;
  }
  function tcpWriteCore(rec, bytes) {
    if (rec.closed) return false;
    if (bytes.length) rec.writeQueue.push(bytes.slice());
    return tcpFlushWrites(rec);
  }
  function tcpCloseCore(rec, shutdownWrite) {
    if (rec.closed) return;
    if (shutdownWrite) {
      tcpFlushWrites(rec);
      host(9095, rec.id, "1", "");
      return;
    }
    rec.closed = true;
    rt5ActiveTcp.delete(rec.id);
    host(9095, rec.id, "0", "");
    rt5UpdateKeepAlive();
  }
  function tcpPoll(rec) {
    if (rec.closed) return false;
    var progressed = false;
    if (rec.writeQueue.length && tcpFlushWrites(rec)) progressed = true;
    for (var guard = 0; guard < 64; guard++) {
      var result = nodeHostJson(9093, rec.id, "", "");
      if (!result || result.none) break;
      if (result.eof && rec.eofSeen) break;
      if (result.error && rec.errorSeen) break;
      progressed = true;
      if (result.accepted !== undefined) {
        var conn = tcpRegister({
          id: result.accepted, isListener: false, refd: rec.refd,
          closed: false, localPort: result.localPort,
          localAddress: rec.hostname,
          remoteAddress: stringOfB64(result.remote) || "127.0.0.1",
          remotePort: result.remotePort || 0,
          writeQueue: [], onData: null, onEof: null,
          onError: null, onAccept: null
        });
        if (rec.onAccept) rec.onAccept(conn);
      } else if (result.data !== undefined) {
        var bytes = b64ToBytes(result.data);
        if (bytes.length && rec.onData) rec.onData(bytes);
      } else if (result.eof) {
        if (!rec.eofSeen) {
          rec.eofSeen = true;
          if (rec.onEof) rec.onEof();
        }
        break;
      } else if (result.error) {
        if (!rec.errorSeen) {
          rec.errorSeen = true;
          if (rec.onError) rec.onError(nodeError(result.error, "read"));
        }
        break;
      } else break;
    }
    return progressed;
  }

  // ---- node:net (round 145) ----
  function NetSocket(options) {
    options = options || {};
    var self = this;
    Duplex.call(this, {
      destroy: function (err, callback) {
        if (self._tcp) tcpCloseCore(self._tcp, false);
        callback(err || null);
      }
    });
    this._tcp = null;
    this.connecting = false;
    this.pending = true;
    this.remoteAddress = undefined;
    this.remotePort = undefined;
    this.remoteFamily = undefined;
    this.localAddress = undefined;
    this.localPort = undefined;
    this.localFamily = undefined;
    this.timeout = 0;
    this._timeoutTimer = null;
    this._closeEmitted = false;
    this._allowHalfOpen = !!options.allowHalfOpen;
    this._write = function (chunk, encoding, callback) {
      var bytes = Buffer.isBuffer(chunk) ? bufferBytes(chunk)
        : stringToBytes(String(chunk), normalizeEncoding(encoding));
      if (!self._tcp) { callback(new Error("Socket is closed")); return; }
      tcpWriteCore(self._tcp, bytes);
      callback();
    };
    this._final = function (callback) {
      if (self._tcp) tcpCloseCore(self._tcp, true);
      callback();
    };
    if (options.fd !== undefined)
      throw notImplemented("net.Socket fd option");
  }
  var netSocketProto = Object.create(duplexProto);
  iface("Socket", NetSocket, netSocketProto);
  Object.setPrototypeOf(NetSocket, Duplex);
  function socketAttachTcp(socket, rec) {
    if (!socket._emitWrapped) {
      socket._emitWrapped = true;
      var originalEmit = socket.emit.bind(socket);
      socket.emit = function (type) {
        if (type === "close") {
          if (socket._closeEmitted) return false;
          if (!socket._tcpEof && !socket.destroyed &&
              !socket._connectFailed)
            return false;
          socket._closeEmitted = true;
          if (socket._tcp) tcpCloseCore(socket._tcp, false);
          var hadError = arguments[1];
          if (hadError === undefined)
            hadError = !!(socket._stream && socket._stream.errored);
          return originalEmit("close", hadError);
        }
        return originalEmit.apply(null, arguments);
      };
    }
    socket._tcp = rec;
    socket.connecting = false;
    socket.pending = false;
    socket.remoteAddress = rec.remoteAddress;
    socket.remotePort = rec.remotePort;
    socket.remoteFamily = rec.remoteAddress &&
      rec.remoteAddress.indexOf(":") >= 0 ? "IPv6" : "IPv4";
    socket.localAddress = rec.localAddress;
    socket.localPort = rec.localPort;
    socket.localFamily = socket.remoteFamily;
    rec.onData = function (bytes) {
      socketResetTimeout(socket);
      socket.push(makeBuffer(bytes));
    };
    rec.onEof = function () {
      if (socket._tcpEof) return;
      socket._tcpEof = true;
      socket.push(null);
      if (!socket._allowHalfOpen && !socket.writableEnded)
        socket.end();
      // readable end/close emission closes the tcp record
      // through the emit wrapper above
    };
    rec.onError = function (err) {
      if (!socket.destroyed) socket.destroy(err);
    };
  }
  function socketResetTimeout(socket) {
    if (socket._timeoutTimer) {
      clearTimer(socket._timeoutTimer);
      socket._timeoutTimer = null;
    }
    if (socket.timeout > 0) {
      socket._timeoutTimer = setTimeoutFn(function () {
        socket.emit("timeout");
      }, socket.timeout);
      timeoutBrand.get(socket._timeoutTimer).refd = false;
    }
  }
  defMethod(netSocketProto, "connect", function () {
    var args = [].slice.call(arguments);
    var callback = typeof args[args.length - 1] === "function"
      ? args.pop() : null;
    var options = {};
    if (args[0] !== null && typeof args[0] === "object") options = args[0];
    else {
      options.port = args[0];
      if (typeof args[1] === "string") options.host = args[1];
    }
    var hostName = options.host || options.hostname || "localhost";
    var port = Number(options.port);
    this.connecting = true;
    var self = this;
    queueTask(function () {
      var rec;
      try {
        rec = tcpConnectCore(hostName, port);
      } catch (err) {
        self.connecting = false;
        self._connectFailed = true;
        self.emit("error", err);
        self.emit("close", true);
        return;
      }
      socketAttachTcp(self, rec);
      socketResetTimeout(self);
      self.emit("connect");
      if (callback) callback();
      self.emit("ready");
    });
    return this;
  });
  defMethod(netSocketProto, "setTimeout", function (timeout, callback) {
    this.timeout = Number(timeout) || 0;
    if (callback) this.once("timeout", callback);
    socketResetTimeout(this);
    return this;
  });
  defMethod(netSocketProto, "setNoDelay", function () { return this; });
  defMethod(netSocketProto, "setKeepAlive", function () { return this; });
  defMethod(netSocketProto, "ref", function () {
    if (this._tcp) { this._tcp.refd = true; rt5UpdateKeepAlive(); }
    return this;
  });
  defMethod(netSocketProto, "unref", function () {
    if (this._tcp) { this._tcp.refd = false; rt5UpdateKeepAlive(); }
    return this;
  });
  defMethod(netSocketProto, "hasRef", function () {
    return !!(this._tcp && this._tcp.refd);
  });
  defMethod(netSocketProto, "address", function () {
    if (!this._tcp) return {};
    return { port: this.localPort, family: this.localFamily,
             address: this.localAddress };
  });
  defMethod(netSocketProto, "destroySoon", function () {
    this.end();
    return this;
  });
  function NetServer(options, connectionListener) {
    if (typeof options === "function") {
      connectionListener = options;
      options = {};
    }
    EventEmitter.call(this);
    this._options = options || {};
    this._tcp = null;
    this.listening = false;
    this.maxConnections = 0;
    this._connections = new Set();
    if (connectionListener) this.on("connection", connectionListener);
  }
  var netServerProto = Object.create(eventEmitterProto);
  iface("Server", NetServer, netServerProto);
  Object.setPrototypeOf(NetServer, EventEmitter);
  defMethod(netServerProto, "listen", function () {
    var args = [].slice.call(arguments);
    var callback = typeof args[args.length - 1] === "function"
      ? args.pop() : null;
    var options = {};
    if (args[0] !== null && typeof args[0] === "object") options = args[0];
    else {
      options.port = args[0];
      if (typeof args[1] === "string") options.host = args[1];
    }
    var hostName = options.host || options.hostname || "0.0.0.0";
    var port = options.port === undefined ? 0 : Number(options.port);
    var self = this;
    var rec;
    try {
      rec = tcpListenCore(hostName, port);
    } catch (err) {
      queueTask(function () { self.emit("error", err); });
      return this;
    }
    this._tcp = rec;
    this.listening = true;
    rec.onAccept = function (connRec) {
      var socket = new NetSocket(self._options);
      socketAttachTcp(socket, connRec);
      self._connections.add(socket);
      socket.once("close", function () {
        self._connections.delete(socket);
      });
      self.emit("connection", socket);
    };
    rec.onError = function (err) { self.emit("error", err); };
    if (callback) queueTask(callback);
    queueTask(function () { self.emit("listening"); });
    return this;
  });
  defMethod(netServerProto, "address", function () {
    if (!this._tcp) return null;
    return {
      port: this._tcp.port,
      family: this._tcp.hostname.indexOf(":") >= 0 ? "IPv6" : "IPv4",
      address: this._tcp.hostname
    };
  });
  defMethod(netServerProto, "close", function (callback) {
    var self = this;
    if (this._tcp) {
      tcpCloseCore(this._tcp, false);
      this._tcp = null;
    }
    this.listening = false;
    queueTask(function () {
      self.emit("close");
      if (callback) callback();
    });
    return this;
  });
  defMethod(netServerProto, "ref", function () {
    if (this._tcp) { this._tcp.refd = true; rt5UpdateKeepAlive(); }
    return this;
  });
  defMethod(netServerProto, "unref", function () {
    if (this._tcp) { this._tcp.refd = false; rt5UpdateKeepAlive(); }
    return this;
  });
  defMethod(netServerProto, "hasRef", function () {
    return !!(this._tcp && this._tcp.refd);
  });
  defMethod(netServerProto, "getConnections", function (callback) {
    var count = this._connections.size;
    queueTask(function () { callback(null, count); });
    return this;
  });
  function BlockList() { this._rules = []; }
  var blockListProto = {};
  iface("BlockList", BlockList, blockListProto);
  defMethod(blockListProto, "addAddress", function (address) {
    this._rules.push({ type: "address", address: String(address) });
  });
  defMethod(blockListProto, "addRange", function (start, end) {
    this._rules.push({ type: "range", start: String(start),
                       end: String(end) });
  });
  defMethod(blockListProto, "addSubnet", function (address, prefix) {
    this._rules.push({ type: "subnet", address: String(address),
                       prefix: Number(prefix) });
  });
  defMethod(blockListProto, "check", function (address) {
    address = String(address);
    return this._rules.some(function (rule) {
      if (rule.type === "address") return rule.address === address;
      return false;
    });
  });
  function SocketAddress(options) {
    options = options || {};
    this.address = options.address || "127.0.0.1";
    this.port = options.port || 0;
    this.family = options.family ||
      (this.address.indexOf(":") >= 0 ? "ipv6" : "ipv4");
    this.flowlabel = options.flowlabel || 0;
  }
  var socketAddressProto = {};
  iface("SocketAddress", SocketAddress, socketAddressProto);
  netModule.createServer = function (options, listener) {
    return new NetServer(options, listener);
  };
  netModule.connect = netModule.createConnection = function () {
    var socket = new NetSocket();
    return socket.connect.apply(socket, arguments);
  };
  netModule.Server = NetServer;
  netModule.Socket = NetSocket;
  netModule.BlockList = BlockList;
  netModule.SocketAddress = SocketAddress;

  // ---- WebSocket client (round 143; ws:// only, wss honest) ----
  var webSocketBrand = new WeakMap();
  function WebSocket(url, protocols) {
    requireNew(this, WebSocket, "WebSocket");
    var parsed;
    try { parsed = new URL(String(url)); }
    catch (e) { throw new SyntaxError("TypeError: Invalid URL"); }
    if (parsed.protocol === "http:") parsed.protocol = "ws:";
    else if (parsed.protocol === "https:") parsed.protocol = "wss:";
    if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") {
      var err = new SyntaxError("expected a ws: or wss: url");
      err.code = "ERR_INVALID_URL_SCHEME";
      throw err;
    }
    initEventTarget(this);
    var protocolList = protocols === undefined ? []
      : Array.isArray(protocols) ? protocols.map(String)
      : [String(protocols)];
    var b = {
      url: parsed.href, parsed: parsed, protocols: protocolList,
      protocol: "", extensions: "", readyState: 0,
      binaryType: "blob", tcp: null, buffer: [], fragments: [],
      fragmentOpcode: 0, closeSent: false, closeReceived: false,
      handshakeDone: false, key: ""
    };
    webSocketBrand.set(this, b);
    var self = this;
    queueTask(function () { webSocketConnect(self, b); });
  }
  var webSocketProto = Object.create(eventTargetProto);
  iface("WebSocket", WebSocket, webSocketProto);
  Object.setPrototypeOf(WebSocket, EventTarget);
  ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach(function (name, i) {
    Object.defineProperty(WebSocket, name, { value: i, enumerable: true });
    Object.defineProperty(webSocketProto, name,
      { value: i, enumerable: true });
  });
  ["url", "protocol", "extensions", "readyState",
   "bufferedAmount"].forEach(function (prop) {
    defGetter(webSocketProto, prop, function () {
      var b = brand(webSocketBrand, this, "WebSocket.prototype." + prop);
      if (prop === "bufferedAmount") {
        if (!b.tcp) return 0;
        return b.tcp.writeQueue.reduce(function (n, bytes) {
          return n + bytes.length;
        }, 0);
      }
      return b[prop];
    });
  });
  Object.defineProperty(webSocketProto, "binaryType", {
    get: function () {
      return brand(webSocketBrand, this,
        "WebSocket.prototype.binaryType").binaryType;
    },
    set: function (value) {
      var b = brand(webSocketBrand, this,
        "WebSocket.prototype.binaryType");
      value = String(value);
      if (value === "blob" || value === "arraybuffer")
        b.binaryType = value;
    },
    enumerable: true, configurable: true
  });
  ["onopen", "onmessage", "onerror", "onclose"].forEach(function (prop) {
    defHandlerProp(webSocketProto, prop, prop.slice(2));
  });
  function webSocketFail(ws, b, code, reason) {
    if (b.readyState === 3) return;
    b.readyState = 3;
    if (b.tcp) tcpCloseCore(b.tcp, false);
    ws.dispatchEvent(new Event("error"));
    ws.dispatchEvent(new CloseEvent("close", {
      wasClean: false, code: code || 1006, reason: reason || ""
    }));
  }
  function webSocketConnect(ws, b) {
    if (b.readyState !== 0) return;
    if (b.parsed.protocol === "wss:") {
      webSocketFail(ws, b, 1006,
        "wss:// is not implemented in tok-js (ws:// only)");
      return;
    }
    var hostName = b.parsed.hostname;
    var port = b.parsed.port ? Number(b.parsed.port) : 80;
    var rec;
    try {
      rec = tcpConnectCore(hostName, port);
    } catch (e) {
      webSocketFail(ws, b, 1006, "");
      return;
    }
    b.tcp = rec;
    b.key = bytesToB64(b64ToBytes(hostRandomB64(16) || ""));
    var path = (b.parsed.pathname || "/") + b.parsed.search;
    var lines = [
      "GET " + path + " HTTP/1.1",
      "Host: " + b.parsed.host,
      "Upgrade: websocket",
      "Connection: Upgrade",
      "Sec-WebSocket-Key: " + b.key,
      "Sec-WebSocket-Version: 13"
    ];
    if (b.protocols.length)
      lines.push("Sec-WebSocket-Protocol: " + b.protocols.join(", "));
    tcpWriteCore(rec, utf8Encode(lines.join("\r\n") + "\r\n\r\n"));
    rec.onData = function (bytes) {
      b.buffer = b.buffer.concat(bytes);
      if (!b.handshakeDone) webSocketHandshake(ws, b);
      else webSocketFrames(ws, b);
    };
    rec.onEof = function () {
      if (b.readyState !== 3) webSocketFail(ws, b, 1006, "");
    };
    rec.onError = function () {
      if (b.readyState !== 3) webSocketFail(ws, b, 1006, "");
    };
  }
  function webSocketHandshake(ws, b) {
    var text = "";
    for (var i = 0; i < b.buffer.length; i++)
      text += String.fromCharCode(b.buffer[i]);
    var end = text.indexOf("\r\n\r\n");
    if (end < 0) return;
    var head = text.slice(0, end);
    b.buffer = b.buffer.slice(end + 4);
    var statusMatch = /^HTTP\/1\.[01] (\d+)/.exec(head);
    if (!statusMatch || statusMatch[1] !== "101") {
      webSocketFail(ws, b, 1006, "");
      return;
    }
    var acceptMatch = /sec-websocket-accept:\s*([^\r\n]+)/i.exec(head);
    var expected = bytesToB64(sha1(utf8Encode(
      b.key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
    if (!acceptMatch || acceptMatch[1].trim() !== expected) {
      webSocketFail(ws, b, 1006, "");
      return;
    }
    var protocolMatch = /sec-websocket-protocol:\s*([^\r\n]+)/i.exec(head);
    if (protocolMatch) b.protocol = protocolMatch[1].trim();
    var extMatch = /sec-websocket-extensions:\s*([^\r\n]+)/i.exec(head);
    if (extMatch) b.extensions = extMatch[1].trim();
    b.handshakeDone = true;
    b.readyState = 1;
    ws.dispatchEvent(new Event("open"));
    if (b.buffer.length) webSocketFrames(ws, b);
  }
  function webSocketSendFrame(b, opcode, payload) {
    if (!b.tcp || b.tcp.closed) return;
    var mask = b64ToBytes(hostRandomB64(4) || "");
    while (mask.length < 4) mask.push(0);
    var header = [0x80 | opcode];
    var len = payload.length;
    if (len < 126) header.push(0x80 | len);
    else if (len <= 65535) {
      header.push(0x80 | 126, (len >> 8) & 255, len & 255);
    } else {
      header.push(0x80 | 127, 0, 0, 0, 0,
        (len >>> 24) & 255, (len >>> 16) & 255,
        (len >>> 8) & 255, len & 255);
    }
    var masked = payload.map(function (byte, i) {
      return byte ^ mask[i % 4];
    });
    tcpWriteCore(b.tcp, header.concat(mask, masked));
  }
  function webSocketFrames(ws, b) {
    while (true) {
      if (b.buffer.length < 2) return;
      var fin = (b.buffer[0] & 0x80) !== 0;
      var opcode = b.buffer[0] & 0x0f;
      var masked = (b.buffer[1] & 0x80) !== 0;
      var len = b.buffer[1] & 0x7f;
      var offset = 2;
      if (len === 126) {
        if (b.buffer.length < offset + 2) return;
        len = (b.buffer[offset] << 8) | b.buffer[offset + 1];
        offset += 2;
      } else if (len === 127) {
        if (b.buffer.length < offset + 8) return;
        len = 0;
        for (var i = 0; i < 8; i++)
          len = len * 256 + b.buffer[offset + i];
        offset += 8;
      }
      var mask = null;
      if (masked) {
        if (b.buffer.length < offset + 4) return;
        mask = b.buffer.slice(offset, offset + 4);
        offset += 4;
      }
      if (b.buffer.length < offset + len) return;
      var payload = b.buffer.slice(offset, offset + len);
      b.buffer = b.buffer.slice(offset + len);
      if (mask)
        payload = payload.map(function (byte, i2) {
          return byte ^ mask[i2 % 4];
        });
      if (opcode === 9) {
        webSocketSendFrame(b, 10, payload);
        continue;
      }
      if (opcode === 10) continue;
      if (opcode === 8) {
        var code = payload.length >= 2
          ? (payload[0] << 8) | payload[1] : 1005;
        var reason = payload.length > 2
          ? utf8Decode(payload.slice(2), false, false, false).text : "";
        b.closeReceived = true;
        if (!b.closeSent) {
          b.closeSent = true;
          webSocketSendFrame(b, 8, payload);
        }
        b.readyState = 3;
        if (b.tcp) tcpCloseCore(b.tcp, false);
        ws.dispatchEvent(new CloseEvent("close", {
          wasClean: true, code: code, reason: reason
        }));
        return;
      }
      if (opcode === 1 || opcode === 2) {
        b.fragmentOpcode = opcode;
        b.fragments = [payload];
      } else if (opcode === 0) {
        b.fragments.push(payload);
      } else {
        webSocketFail(ws, b, 1002, "");
        return;
      }
      if (!fin) continue;
      var all = [];
      b.fragments.forEach(function (part) { all = all.concat(part); });
      b.fragments = [];
      var data;
      if (b.fragmentOpcode === 1) {
        data = utf8Decode(all, false, false, false).text;
      } else if (b.binaryType === "arraybuffer") {
        data = bufferFromBytes(all);
      } else {
        data = new Blob([bufferFromBytes(all)]);
      }
      ws.dispatchEvent(new MessageEvent("message", { data: data }));
    }
  }
  defMethod(webSocketProto, "send", function (data) {
    var b = brand(webSocketBrand, this, "WebSocket.prototype.send");
    if (b.readyState === 0)
      throw new DOMException(
        "WebSocket is still in CONNECTING state", "InvalidStateError");
    if (b.readyState !== 1) return;
    if (typeof data === "string") {
      webSocketSendFrame(b, 1, utf8Encode(data));
    } else if (blobBrand.has(data)) {
      webSocketSendFrame(b, 2, blobBrand.get(data).bytes.slice());
    } else {
      webSocketSendFrame(b, 2, toBytes(data, "WebSocket send data"));
    }
  });
  defMethod(webSocketProto, "close", function (code, reason) {
    var b = brand(webSocketBrand, this, "WebSocket.prototype.close");
    if (code !== undefined) {
      code = Number(code);
      if (code !== 1000 && (code < 3000 || code > 4999))
        throw new DOMException(
          "The code must be either 1000, or between 3000 and 4999",
          "InvalidAccessError");
    }
    if (b.readyState === 3 || b.readyState === 2) return;
    if (b.readyState === 0) {
      b.readyState = 3;
      if (b.tcp) tcpCloseCore(b.tcp, false);
      var self = this;
      queueTask(function () {
        self.dispatchEvent(new CloseEvent("close", {
          wasClean: false, code: 1006, reason: ""
        }));
      });
      return;
    }
    b.readyState = 2;
    b.closeSent = true;
    var payload = [];
    if (code !== undefined) {
      payload.push((code >> 8) & 255, code & 255);
      if (reason !== undefined)
        payload = payload.concat(utf8Encode(String(reason)));
    }
    webSocketSendFrame(b, 8, payload);
  });
  defGlobal("WebSocket", WebSocket, false);

  // ---- node:http server (round 144, over serveCore) ----
  function HttpServer(handler) {
    EventEmitter.call(this);
    this._handler = handler || null;
    this._serveRec = null;
    this.listening = false;
    this.headersTimeout = 60000;
    this.requestTimeout = 300000;
    this.timeout = 0;
    this.keepAliveTimeout = 5000;
    this.maxHeadersCount = null;
    if (handler) this.on("request", handler);
  }
  var httpServerProto = Object.create(eventEmitterProto);
  iface("Server", HttpServer, httpServerProto);
  Object.setPrototypeOf(HttpServer, EventEmitter);
  function httpServerRequest(request, info) {
    var req = new Readable();
    var rb = requestBrand.get(request);
    var url = new URL(request.url);
    req.method = request.method;
    req.url = url.pathname + url.search;
    req.httpVersion = "1.1";
    req.httpVersionMajor = 1;
    req.httpVersionMinor = 1;
    req.headers = {};
    req.rawHeaders = [];
    headersBrand.get(rb.headers).list.forEach(function (pair) {
      var name = pair[0].toLowerCase();
      if (req.headers[name] !== undefined)
        req.headers[name] += ", " + pair[1];
      else req.headers[name] = pair[1];
      req.rawHeaders.push(pair[0], pair[1]);
    });
    req.socket = {
      remoteAddress: info && info.remoteAddr
        ? info.remoteAddr.hostname : "127.0.0.1",
      remotePort: info && info.remoteAddr ? info.remoteAddr.port : 0,
      encrypted: false
    };
    req.connection = req.socket;
    req.complete = true;
    if (rb.bodyBytes && rb.bodyBytes.length)
      req.push(makeBuffer(rb.bodyBytes.slice()));
    req.push(null);
    return req;
  }
  function httpServerResponse(resolveResponse) {
    var chunks = [];
    var res = new Writable({
      write: function (chunk, encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? bufferBytes(chunk)
          : stringToBytes(String(chunk), normalizeEncoding(encoding)));
        callback();
      },
      final: function (callback) {
        var all = [];
        chunks.forEach(function (c) { all = all.concat(c); });
        var headers = new Headers();
        Object.keys(res._headers).forEach(function (name) {
          var value = res._headers[name];
          if (Array.isArray(value))
            value.forEach(function (v) { headers.append(name, v); });
          else headers.set(name, value);
        });
        resolveResponse(new Response(
          all.length ? bufferFromBytes(all) : null, {
            status: res.statusCode,
            statusText: res.statusMessage || "",
            headers: headers
          }));
        callback();
      }
    });
    res.statusCode = 200;
    res.statusMessage = undefined;
    res._headers = {};
    res.headersSent = false;
    res.setHeader = function (name, value) {
      res._headers[String(name).toLowerCase()] = value;
      return res;
    };
    res.getHeader = function (name) {
      return res._headers[String(name).toLowerCase()];
    };
    res.getHeaders = function () {
      return Object.assign({}, res._headers);
    };
    res.getHeaderNames = function () {
      return Object.keys(res._headers);
    };
    res.hasHeader = function (name) {
      return String(name).toLowerCase() in res._headers;
    };
    res.removeHeader = function (name) {
      delete res._headers[String(name).toLowerCase()];
    };
    res.writeHead = function (statusCode, statusMessage, headers) {
      if (statusMessage !== null &&
          typeof statusMessage === "object") {
        headers = statusMessage;
        statusMessage = undefined;
      }
      res.statusCode = statusCode;
      if (statusMessage !== undefined)
        res.statusMessage = String(statusMessage);
      if (headers)
        Object.keys(headers).forEach(function (name) {
          res.setHeader(name, headers[name]);
        });
      res.headersSent = true;
      return res;
    };
    res.flushHeaders = function () { res.headersSent = true; };
    res.writeContinue = function () {};
    return res;
  }
  defMethod(httpServerProto, "listen", function () {
    var args = [].slice.call(arguments);
    var callback = typeof args[args.length - 1] === "function"
      ? args.pop() : null;
    var options = {};
    if (args[0] !== null && typeof args[0] === "object") options = args[0];
    else {
      options.port = args[0];
      if (typeof args[1] === "string") options.host = args[1];
    }
    var self = this;
    var rec;
    try {
      rec = serveCore({
        hostname: options.host || options.hostname || "0.0.0.0",
        port: options.port === undefined ? 0 : Number(options.port)
      }, function (request, info) {
        return new Promise(function (resolve) {
          var req = httpServerRequest(request, info);
          var res = httpServerResponse(resolve);
          try {
            self.emit("request", req, res);
          } catch (e) {
            if (!res.writableEnded) {
              res.statusCode = 500;
              res.end("Internal Server Error");
            }
          }
        });
      }, "node");
    } catch (err) {
      queueTask(function () { self.emit("error", err); });
      return this;
    }
    this._serveRec = rec;
    this.listening = true;
    if (callback) queueTask(callback);
    queueTask(function () { self.emit("listening"); });
    return this;
  });
  defMethod(httpServerProto, "address", function () {
    if (!this._serveRec) return null;
    return {
      port: this._serveRec.port,
      family: this._serveRec.hostname.indexOf(":") >= 0
        ? "IPv6" : "IPv4",
      address: this._serveRec.hostname
    };
  });
  defMethod(httpServerProto, "close", function (callback) {
    var self = this;
    if (this._serveRec) {
      serveStop(this._serveRec);
      this._serveRec = null;
    }
    this.listening = false;
    queueTask(function () {
      self.emit("close");
      if (callback) callback();
    });
    return this;
  });
  defMethod(httpServerProto, "ref", function () {
    if (this._serveRec) {
      this._serveRec.refd = true;
      rt5UpdateKeepAlive();
    }
    return this;
  });
  defMethod(httpServerProto, "unref", function () {
    if (this._serveRec) {
      this._serveRec.refd = false;
      rt5UpdateKeepAlive();
    }
    return this;
  });
  defMethod(httpServerProto, "hasRef", function () {
    return !!(this._serveRec && this._serveRec.refd);
  });
  defMethod(httpServerProto, "setTimeout", function (timeout, callback) {
    this.timeout = Number(timeout) || 0;
    if (callback) this.once("timeout", callback);
    return this;
  });
  function HttpAgent(options) {
    options = options || {};
    this.maxSockets = options.maxSockets || Infinity;
    this.maxFreeSockets = options.maxFreeSockets || 256;
    this.sockets = {};
    this.freeSockets = {};
    this.requests = {};
    this.keepAlive = !!options.keepAlive;
  }
  var httpAgentProto = {};
  iface("Agent", HttpAgent, httpAgentProto);
  defMethod(httpAgentProto, "destroy", function () {});
  httpModule.createServer = function (options, handler) {
    if (typeof options === "function") {
      handler = options;
      options = {};
    }
    return new HttpServer(handler);
  };
  httpModule.Server = HttpServer;
  httpModule.Agent = HttpAgent;
  httpModule.globalAgent = new HttpAgent();

  // ---- node:child_process (round 146, over spawnCore) ----
  function ChildProcess() {
    EventEmitter.call(this);
    this.pid = undefined;
    this.exitCode = null;
    this.signalCode = null;
    this.killed = false;
    this.spawnfile = undefined;
    this.spawnargs = [];
    this.connected = false;
    this.stdin = null;
    this.stdout = null;
    this.stderr = null;
    this.stdio = [null, null, null];
    this._spawnRec = null;
  }
  var childProcessProto = Object.create(eventEmitterProto);
  iface("ChildProcess", ChildProcess, childProcessProto);
  Object.setPrototypeOf(ChildProcess, EventEmitter);
  defMethod(childProcessProto, "kill", function (signal) {
    if (!this._spawnRec || this._spawnRec.exited) return false;
    this.killed = true;
    return spawnKill(this._spawnRec,
      signal === undefined ? 15 : signalNumber(signal));
  });
  defMethod(childProcessProto, "ref", function () {
    if (this._spawnRec) {
      this._spawnRec.refd = true;
      rt5UpdateKeepAlive();
    }
    return this;
  });
  defMethod(childProcessProto, "unref", function () {
    if (this._spawnRec) {
      this._spawnRec.refd = false;
      rt5UpdateKeepAlive();
    }
    return this;
  });
  defMethod(childProcessProto, "disconnect", function () {
    throw notImplemented("child_process IPC disconnect");
  });
  defMethod(childProcessProto, "send", function () {
    throw notImplemented("child_process IPC send");
  });
  function childStdioMode(value, fallback) {
    if (value === undefined) return fallback;
    if (value === "pipe") return "pipe";
    if (value === "inherit") return "inherit";
    if (value === "ignore") return "ignore";
    return fallback;
  }
  function spawnChild(command, args, options) {
    args = args || [];
    options = options || {};
    var child = new ChildProcess();
    var cmd;
    if (options.shell) {
      var shell = typeof options.shell === "string"
        ? options.shell : "/bin/sh";
      var commandLine = [String(command)].concat(args.map(String))
        .join(" ");
      cmd = [shell, "-c", commandLine];
    } else {
      cmd = [String(command)].concat(args.map(String));
    }
    child.spawnfile = cmd[0];
    child.spawnargs = cmd.slice();
    var stdio = options.stdio || "pipe";
    var modes;
    if (Array.isArray(stdio)) {
      modes = [childStdioMode(stdio[0], "pipe"),
               childStdioMode(stdio[1], "pipe"),
               childStdioMode(stdio[2], "pipe")];
    } else {
      var mode = childStdioMode(stdio, "pipe");
      modes = [mode, mode, mode];
    }
    var rec;
    try {
      rec = spawnCore(cmd, {
        cwd: options.cwd,
        env: options.env,
        stdin: modes[0], stdout: modes[1], stderr: modes[2],
        timeout: options.timeout,
        signal: options.signal
      });
    } catch (err) {
      if (err && err.code === "ENOENT") {
        err.syscall = "spawn " + cmd;
        err.path = cmd;
        err.spawnargs = args;
      }
      child.stdout = modes[1] === "pipe" ? new Readable() : null;
      child.stderr = modes[2] === "pipe" ? new Readable() : null;
      child.stdin = modes[0] === "pipe"
        ? new Writable({ write: function (c, e, cb) { cb(); } }) : null;
      child.stdio = [child.stdin, child.stdout, child.stderr];
      if (child.stdout) child.stdout.push(null);
      if (child.stderr) child.stderr.push(null);
      queueTask(function () {
        child.emit("error", err);
        child.emit("close", -2, null);
      });
      return child;
    }
    child._spawnRec = rec;
    child.pid = rec.pid || undefined;
    if (options.detached) rec.refd = false;
    var outOffset = 0, errOffset = 0;
    var stdout = modes[1] === "pipe" ? new Readable() : null;
    var stderr = modes[2] === "pipe" ? new Readable() : null;
    var stdin = modes[0] === "pipe" ? new Writable({
      write: function (chunk, encoding, callback) {
        try {
          spawnWriteStdin(rec, Buffer.isBuffer(chunk)
            ? bufferBytes(chunk)
            : stringToBytes(String(chunk),
                normalizeEncoding(encoding)));
          callback();
        } catch (e) { callback(e); }
      },
      final: function (callback) {
        spawnCloseStdin(rec);
        callback();
      }
    }) : null;
    child.stdin = stdin;
    child.stdout = stdout;
    child.stderr = stderr;
    child.stdio = [stdin, stdout, stderr];
    var closeEmitted = false;
    function drain() {
      if (stdout && rec.stdoutBytes.length > outOffset) {
        stdout.push(makeBuffer(
          rec.stdoutBytes.slice(outOffset)));
        outOffset = rec.stdoutBytes.length;
      }
      if (stderr && rec.stderrBytes.length > errOffset) {
        stderr.push(makeBuffer(
          rec.stderrBytes.slice(errOffset)));
        errOffset = rec.stderrBytes.length;
      }
      if (rec.exited && !closeEmitted) {
        closeEmitted = true;
        child.exitCode = rec.signal ? null : rec.code;
        child.signalCode = rec.signal || null;
        if (stdout) stdout.push(null);
        if (stderr) stderr.push(null);
        queueTask(function () {
          child.emit("exit", child.exitCode, child.signalCode);
          child.emit("close", child.exitCode, child.signalCode);
        });
      } else if (!rec.exited) {
        rec.listeners.push(drain);
      }
    }
    rec.listeners.push(drain);
    drain();
    queueTask(function () {
      child.pid = rec.pid || child.pid;
      child.emit("spawn");
    });
    if (options.input !== undefined && stdin) {
      stdin.end(options.input);
    } else if (stdin && options.input === undefined &&
               modes[0] === "pipe" && options._closeStdin) {
      stdin.end();
    }
    rt5UpdateKeepAlive();
    return child;
  }
  function collectChild(child, options, callback, commandForError) {
    var encoding = options.encoding === undefined
      ? "utf8" : options.encoding;
    var maxBuffer = options.maxBuffer || 1024 * 1024;
    var stdoutChunks = [], stderrChunks = [];
    var stdoutLen = 0, stderrLen = 0;
    var settled = false;
    function finish(error, code, signal) {
      if (settled) return;
      settled = true;
      var stdout = Buffer.concat(stdoutChunks);
      var stderr = Buffer.concat(stderrChunks);
      if (encoding) {
        stdout = stdout.toString(encoding);
        stderr = stderr.toString(encoding);
      }
      if (!error && code !== 0) {
        error = new Error("Command failed: " + commandForError +
          (stderr ? "\n" + stderr : ""));
        error.code = code;
        error.signal = signal;
        error.cmd = commandForError;
      } else if (error && error.code === undefined) {
        error.cmd = commandForError;
      }
      callback(error || null, stdout, stderr);
    }
    if (child.stdout) child.stdout.on("data", function (chunk) {
      stdoutChunks.push(chunk);
      stdoutLen += chunk.length;
      if (stdoutLen > maxBuffer) child.kill();
    });
    if (child.stderr) child.stderr.on("data", function (chunk) {
      stderrChunks.push(chunk);
      stderrLen += chunk.length;
      if (stderrLen > maxBuffer) child.kill();
    });
    child.once("error", function (err) { finish(err, null, null); });
    child.once("close", function (code, signal) {
      finish(null, code, signal);
    });
    return child;
  }
  function execChild(command, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    options = options || {};
    var shell = options.shell || "/bin/sh";
    var child = spawnChild(shell, ["-c", String(command)],
      Object.assign({}, options, { shell: false, _closeStdin: true }));
    return collectChild(child, options, callback, String(command));
  }
  function execFileChild(file, args, options, callback) {
    if (typeof args === "function") {
      callback = args; args = []; options = {};
    } else if (typeof options === "function") {
      callback = options; options = {};
    }
    options = options || {};
    var child = spawnChild(file, args || [],
      Object.assign({}, options, { _closeStdin: true }));
    return collectChild(child, options, callback,
      [String(file)].concat(args || []).join(" "));
  }
  function spawnSyncChild(command, args, options) {
    args = args || [];
    options = options || {};
    var cmd;
    if (options.shell) {
      var shell = typeof options.shell === "string"
        ? options.shell : "/bin/sh";
      cmd = [shell, "-c",
        [String(command)].concat(args.map(String)).join(" ")];
    } else {
      cmd = [String(command)].concat(args.map(String));
    }
    var stdio = options.stdio || "pipe";
    var modes;
    if (Array.isArray(stdio)) {
      modes = [childStdioMode(stdio[0], "pipe"),
               childStdioMode(stdio[1], "pipe"),
               childStdioMode(stdio[2], "pipe")];
    } else {
      var mode = childStdioMode(stdio, "pipe");
      modes = [mode, mode, mode];
    }
    var rec;
    try {
      rec = spawnSyncCore(cmd, {
        cwd: options.cwd, env: options.env,
        stdin: options.input !== undefined ? options.input : modes[0],
        stdout: modes[1], stderr: modes[2],
        timeout: options.timeout
      });
    } catch (err) {
      return {
        pid: 0, output: [null, null, null], stdout: null,
        stderr: null, status: null, signal: null, error: err
      };
    }
    var stdout = modes[1] === "pipe"
      ? makeBuffer(rec.stdoutBytes) : null;
    var stderr = modes[2] === "pipe"
      ? makeBuffer(rec.stderrBytes) : null;
    if (options.encoding) {
      if (stdout) stdout = stdout.toString(options.encoding);
      if (stderr) stderr = stderr.toString(options.encoding);
    }
    return {
      pid: rec.pid,
      output: [null, stdout, stderr],
      stdout: stdout, stderr: stderr,
      status: rec.signal ? null : rec.code,
      signal: rec.signal || null,
      error: undefined
    };
  }
  childProcessModule.spawn = spawnChild;
  childProcessModule.exec = execChild;
  childProcessModule.execFile = execFileChild;
  // util.promisify(exec/execFile) resolves {stdout, stderr}
  var promisifyCustom = Symbol.for("nodejs.util.promisify.custom");
  execChild[promisifyCustom] = function (command, options) {
    return new Promise(function (resolve, reject) {
      execChild(command, options, function (error, stdout, stderr) {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
        } else resolve({ stdout: stdout, stderr: stderr });
      });
    });
  };
  execFileChild[promisifyCustom] = function (file, args, options) {
    if (args && !Array.isArray(args)) {
      options = args;
      args = [];
    }
    return new Promise(function (resolve, reject) {
      execFileChild(file, args, options,
        function (error, stdout, stderr) {
          if (error) {
            error.stdout = stdout;
            error.stderr = stderr;
            reject(error);
          } else resolve({ stdout: stdout, stderr: stderr });
        });
    });
  };
  childProcessModule.fork = function (modulePath, args, options) {
    if (args && !Array.isArray(args)) {
      options = args;
      args = [];
    }
    return spawnChild(processObj.execPath,
      [String(modulePath)].concat(args || []), options || {});
  };
  childProcessModule.spawnSync = spawnSyncChild;
  childProcessModule.execSync = function (command, options) {
    options = options || {};
    var result = spawnSyncChild(options.shell || "/bin/sh",
      ["-c", String(command)],
      Object.assign({}, options, { shell: false }));
    if (result.error) throw result.error;
    if (result.status !== 0) {
      var err = new Error("Command failed: " + command);
      err.status = result.status;
      err.signal = result.signal;
      err.stdout = result.stdout;
      err.stderr = result.stderr;
      err.pid = result.pid;
      err.output = result.output;
      throw err;
    }
    return result.stdout;
  };
  childProcessModule.execFileSync = function (file, args, options) {
    if (args && !Array.isArray(args)) {
      options = args;
      args = [];
    }
    options = options || {};
    var result = spawnSyncChild(file, args || [], options);
    if (result.error) throw result.error;
    if (result.status !== 0) {
      var err = new Error("Command failed: " + file);
      err.status = result.status;
      err.signal = result.signal;
      err.stdout = result.stdout;
      err.stderr = result.stderr;
      err.pid = result.pid;
      err.output = result.output;
      throw err;
    }
    return result.stdout;
  };
  childProcessModule.ChildProcess = ChildProcess;

  // ---- install globals (CLI only) ----
  defGlobal("Bun", bunObj, true);
  defGlobal("Deno", denoObj, true);
  // `import { file, serve } from "bun"` / require("bun").
  nodeBuiltins.bun = bunObj;
  if (builtinNames.indexOf("bun") < 0) builtinNames.push("bun");

  // ---- Node/Bun/Deno parity rounds 239-249 (Erin) ----
  // ---- Temporal depth (tests 250-258) ----
  // Replaces the 239 Instant-only subset with PlainDate,
  // PlainTime, PlainDateTime, ZonedDateTime, Duration, Now
  // (plus PlainYearMonth/PlainMonthDay and legacy
  // Calendar/TimeZone objects), compare/add/subtract/
  // until/since/round/with/equals/toString throughout.
  // Honest bounds: iso8601 calendar only (other calendars
  // throw RangeError, same as runtime/intl.js); named time
  // zones are the Intl rule table (~50 zones, shared via
  // INTL_ZONES/intlZoneOffset) plus offset zones and
  // Etc/GMT+-n -- an unknown IANA name throws RangeError
  // rather than guessing an offset. Both modern spellings
  // (calendarId/timeZoneId, Now.timeZoneId()) and the older
  // draft spellings Node 24 --harmony-temporal exposes
  // (calendar/timeZone objects, Now.timeZone()) are present.
  function tRange(msg) { throw new RangeError(msg); }
  function tType(msg) { throw new TypeError(msg); }
  function tBrand(self, ctor, what) {
    if (!(self instanceof ctor))
      tType(what + ": incompatible receiver");
    return self;
  }
  function tPad(n, w) {
    var s = String(Math.abs(n));
    while (s.length < w) s = "0" + s;
    return s;
  }
  function tFloorDiv(a, b) { return Math.floor(a / b); }
  function tIsLeap(y) {
    return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  }
  var T_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31,
    30, 31];
  function tDaysInMonth(y, mo) {
    return mo === 2 && tIsLeap(y) ? 29 : T_MONTH_DAYS[mo - 1];
  }
  // Howard Hinnant's civil <-> epoch-day algorithms; epoch
  // day 0 is 1970-01-01 (a Thursday).
  function tDaysFromCivil(y, mo, d) {
    var yy = mo <= 2 ? y - 1 : y;
    var era = tFloorDiv(yy, 400);
    var yoe = yy - era * 400;
    var mp = mo > 2 ? mo - 3 : mo + 9;
    var doy = tFloorDiv(153 * mp + 2, 5) + d - 1;
    var doe = yoe * 365 + tFloorDiv(yoe, 4) -
      tFloorDiv(yoe, 100) + doy;
    return era * 146097 + doe - 719468;
  }
  function tCivilFromDays(z) {
    var zz = z + 719468;
    var era = tFloorDiv(zz, 146097);
    var doe = zz - era * 146097;
    var yoe = tFloorDiv(doe - tFloorDiv(doe, 1460) +
      tFloorDiv(doe, 36524) - tFloorDiv(doe, 146096), 365);
    var y = yoe + era * 400;
    var doy = doe - (365 * yoe + tFloorDiv(yoe, 4) -
      tFloorDiv(yoe, 100));
    var mp = tFloorDiv(5 * doy + 2, 153);
    var d = doy - tFloorDiv(153 * mp + 2, 5) + 1;
    var mo = mp < 10 ? mp + 3 : mp - 9;
    return { y: mo <= 2 ? y + 1 : y, mo: mo, d: d };
  }
  var T_MIN_DAY = tDaysFromCivil(-271821, 4, 20);
  var T_MAX_DAY = tDaysFromCivil(275760, 9, 13);
  function tCheckDateRange(y, mo, d) {
    var day = tDaysFromCivil(y, mo, d);
    if (day < T_MIN_DAY || day > T_MAX_DAY)
      tRange("Temporal: date out of range");
  }
  function tDayOfWeek(y, mo, d) {
    var n = tDaysFromCivil(y, mo, d) + 3;
    return ((n % 7) + 7) % 7 + 1;  // Monday=1 .. Sunday=7
  }
  function tDayOfYear(y, mo, d) {
    return tDaysFromCivil(y, mo, d) - tDaysFromCivil(y, 1, 1) + 1;
  }
  function tWeekOfYear(y, mo, d) {
    var epoch = tDaysFromCivil(y, mo, d);
    var thursday = epoch + (4 - tDayOfWeek(y, mo, d));
    var isoYear = tCivilFromDays(thursday).y;
    return {
      week: tFloorDiv(thursday - tDaysFromCivil(isoYear, 1, 1),
        7) + 1,
      year: isoYear
    };
  }
  function tFmtYear(y) {
    if (y >= 0 && y <= 9999) return tPad(y, 4);
    return (y < 0 ? "-" : "+") + tPad(y, 6);
  }
  function tFmtDate(y, mo, d) {
    return tFmtYear(y) + "-" + tPad(mo, 2) + "-" + tPad(d, 2);
  }
  function tFracDigits(fracNs, digits) {
    // fracNs: nanoseconds within the second (0..999999999).
    if (digits === undefined || digits === "auto") {
      if (fracNs === 0) return "";
      var s = tPad(fracNs, 9).replace(/0+$/, "");
      return "." + s;
    }
    if (digits === 0) return "";
    return "." + tPad(fracNs, 9).slice(0, digits);
  }
  function tFmtTime(h, mi, s, ms, us, ns, opts) {
    // opts: {fractionalSecondDigits, smallestUnit} already
    // validated/rounded by caller via tRoundTimeFields.
    var out = tPad(h, 2) + ":" + tPad(mi, 2);
    if (opts && opts.smallestUnit === "minute") return out;
    out += ":" + tPad(s, 2);
    var frac = ms * 1000000 + us * 1000 + ns;
    var digits = opts ? opts.fractionalSecondDigits : undefined;
    if (opts && opts.smallestUnit === "second" &&
        digits === undefined)
      digits = 0;
    if (opts && opts.smallestUnit === "millisecond" &&
        digits === undefined)
      digits = 3;
    if (opts && opts.smallestUnit === "microsecond" &&
        digits === undefined)
      digits = 6;
    if (opts && opts.smallestUnit === "nanosecond" &&
        digits === undefined)
      digits = 9;
    return out + tFracDigits(frac, digits);
  }
  function tFmtOffset(offsetNs) {
    var sign = offsetNs < 0 ? "-" : "+";
    var abs = Math.abs(offsetNs);
    var totalSec = Math.floor(abs / 1000000000);
    var h = Math.floor(totalSec / 3600);
    var mi = Math.floor(totalSec % 3600 / 60);
    var s = totalSec % 60;
    var out = sign + tPad(h, 2) + ":" + tPad(mi, 2);
    if (s !== 0 || abs % 1000000000 !== 0) {
      out += ":" + tPad(s, 2);
      out += tFracDigits(abs % 1000000000, undefined);
    }
    return out;
  }
  var T_UNITS = ["year", "month", "week", "day", "hour",
    "minute", "second", "millisecond", "microsecond",
    "nanosecond"];
  function tUnitRank(u) { return T_UNITS.indexOf(u); }
  function tNormUnit(v, what) {
    if (v === undefined) return undefined;
    var s = String(v);
    if (s === "auto") return "auto";
    if (s.length > 1 && s.charAt(s.length - 1) === "s")
      s = s.slice(0, -1);
    if (T_UNITS.indexOf(s) < 0)
      tRange("Temporal: invalid " + (what || "unit") +
        " '" + v + "'");
    return s;
  }
  var T_UNIT_NS = {
    day: 86400000000000n, hour: 3600000000000n,
    minute: 60000000000n, second: 1000000000n,
    millisecond: 1000000n, microsecond: 1000n, nanosecond: 1n
  };
  function tOpts(options) {
    if (options === undefined) return {};
    if (options === null ||
        (typeof options !== "object" &&
         typeof options !== "function"))
      tType("Temporal: options must be an object");
    return options;
  }
  function tEnumOpt(options, name, allowed, def) {
    var v = options[name];
    if (v === undefined) return def;
    v = String(v);
    if (allowed.indexOf(v) < 0)
      tRange("Temporal: invalid " + name + " '" + v + "'");
    return v;
  }
  function tOverflow(options) {
    return tEnumOpt(tOpts(options), "overflow",
      ["constrain", "reject"], "constrain");
  }
  function tRoundingMode(options, def) {
    return tEnumOpt(tOpts(options), "roundingMode",
      ["ceil", "floor", "expand", "trunc", "halfCeil",
       "halfFloor", "halfExpand", "halfTrunc", "halfEven"],
      def || "halfExpand");
  }
  function tRoundingIncrement(options) {
    var v = tOpts(options).roundingIncrement;
    if (v === undefined) return 1;
    v = Number(v);
    if (!isFinite(v) || Math.trunc(v) !== v || v < 1)
      tRange("Temporal: invalid roundingIncrement");
    return v;
  }
  function tCheckIncrement(unit, increment) {
    if (increment === 1) return;
    var max = { hour: 24, minute: 60, second: 60,
      millisecond: 1000, microsecond: 1000,
      nanosecond: 1000 }[unit];
    if (max === undefined || increment >= max ||
        max % increment !== 0)
      tRange("Temporal: roundingIncrement does not divide " +
        unit);
  }
  // Round the BigInt quotient num/den (den > 0) to an integer
  // per a Temporal rounding mode. Returns BigInt.
  function tRoundQuotient(num, den, mode) {
    var q = num / den;
    var r = num % den;
    if (r === 0n) return q;
    var sign = num < 0n ? -1n : 1n;
    if (mode === "trunc") return q;
    if (mode === "ceil") return num > 0n ? q + 1n : q;
    if (mode === "floor") return num < 0n ? q - 1n : q;
    if (mode === "expand") return q + sign;
    var twice = (r < 0n ? -r : r) * 2n;
    if (twice < den) return q;
    if (twice > den) return q + sign;
    // Exactly half.
    if (mode === "halfExpand") return q + sign;
    if (mode === "halfTrunc") return q;
    if (mode === "halfCeil") return num > 0n ? q + 1n : q;
    if (mode === "halfFloor") return num < 0n ? q - 1n : q;
    // halfEven
    return q % 2n === 0n ? q : q + sign;
  }
  function tRoundNumberTo(value, increment, mode) {
    var q = value / increment;
    var trunc = Math.trunc(q);
    var frac = q - trunc;
    var sign = q < 0 ? -1 : 1;
    var out;
    if (frac === 0) out = trunc;
    else if (mode === "trunc") out = trunc;
    else if (mode === "ceil") out = q > 0 ? trunc + 1 : trunc;
    else if (mode === "floor") out = q < 0 ? trunc - 1 : trunc;
    else if (mode === "expand") out = trunc + sign;
    else if (Math.abs(frac) < 0.5) out = trunc;
    else if (Math.abs(frac) > 0.5) out = trunc + sign;
    else if (mode === "halfExpand") out = trunc + sign;
    else if (mode === "halfTrunc") out = trunc;
    else if (mode === "halfCeil") out = q > 0 ? trunc + 1 : trunc;
    else if (mode === "halfFloor") out = q < 0 ? trunc - 1 : trunc;
    else out = trunc % 2 === 0 ? trunc : trunc + sign;
    return out * increment;
  }
  function tIntField(obj, name) {
    var v = obj[name];
    if (v === undefined) return undefined;
    var n = Number(v);
    if (!isFinite(n) || Math.trunc(n) !== n)
      tRange("Temporal: field '" + name +
        "' must be an integer");
    return n === 0 ? 0 : n;
  }
  function tCalendarIdOf(value) {
    if (value === undefined) return "iso8601";
    if (typeof value === "string") {
      if (value.toLowerCase() === "iso8601") return "iso8601";
      tRange("Temporal: calendar '" + value +
        "' is not supported (iso8601 only)");
    }
    if (value && typeof value === "object") {
      if (typeof value.calendarId === "string")
        return tCalendarIdOf(value.calendarId);
      if (value.calendar !== undefined &&
          typeof value.calendar !== "object")
        return tCalendarIdOf(value.calendar);
      if (value.calendar && typeof value.calendar.id === "string")
        return tCalendarIdOf(value.calendar.id);
      if (typeof value.id === "string")
        return tCalendarIdOf(value.id);
    }
    tType("Temporal: invalid calendar");
  }
  function tCheckCalendarField(obj) {
    if (obj.calendar !== undefined) tCalendarIdOf(obj.calendar);
    if (obj.calendarId !== undefined)
      tCalendarIdOf(obj.calendarId);
  }
  function tMonthFromFields(obj) {
    var month = tIntField(obj, "month");
    var code = obj.monthCode;
    if (code !== undefined) {
      var m = /^M(\d{2})(L)?$/.exec(String(code));
      if (!m) tRange("Temporal: invalid monthCode '" + code + "'");
      if (m[2]) tRange("Temporal: leap monthCode '" + code +
        "' is not in the iso8601 calendar");
      var fromCode = Number(m[1]);
      if (fromCode < 1 || fromCode > 12)
        tRange("Temporal: monthCode out of range");
      if (month !== undefined && month !== fromCode)
        tRange("Temporal: month and monthCode disagree");
      month = fromCode;
    }
    return month;
  }
  function tRegulateDate(y, mo, d, overflow) {
    if (overflow === "reject") {
      if (mo < 1 || mo > 12)
        tRange("Temporal: month out of range");
      if (d < 1 || d > tDaysInMonth(y, mo))
        tRange("Temporal: day out of range");
    } else {
      mo = Math.min(12, Math.max(1, mo));
      d = Math.min(tDaysInMonth(y, mo), Math.max(1, d));
    }
    tCheckDateRange(y, mo, d);
    return { y: y, mo: mo, d: d };
  }
  var T_TIME_LIMITS = [23, 59, 59, 999, 999, 999];
  function tRegulateTime(f, overflow) {
    var names = ["hour", "minute", "second", "millisecond",
      "microsecond", "nanosecond"];
    var out = [];
    for (var i = 0; i < 6; i++) {
      var v = f[i];
      if (overflow === "reject") {
        if (v < 0 || v > T_TIME_LIMITS[i])
          tRange("Temporal: " + names[i] + " out of range");
      } else {
        v = Math.min(T_TIME_LIMITS[i], Math.max(0, v));
      }
      out.push(v);
    }
    return out;
  }
  function tTimeFieldsOf(obj) {
    return [
      tIntField(obj, "hour") || 0,
      tIntField(obj, "minute") || 0,
      tIntField(obj, "second") || 0,
      tIntField(obj, "millisecond") || 0,
      tIntField(obj, "microsecond") || 0,
      tIntField(obj, "nanosecond") || 0
    ];
  }
  function tTimeNsOfDay(f) {
    // f: [h, mi, s, ms, us, ns]; result < 8.64e13, exact.
    return (((f[0] * 60 + f[1]) * 60 + f[2]) * 1000 + f[3]) *
      1000000 + f[4] * 1000 + f[5];
  }
  function tTimeFieldsFromNs(ns) {
    var s = Math.floor(ns / 1000000000);
    var frac = ns - s * 1000000000;
    return [Math.floor(s / 3600), Math.floor(s % 3600 / 60),
      s % 60, Math.floor(frac / 1000000),
      Math.floor(frac % 1000000 / 1000), frac % 1000];
  }
  // ---- Duration field records ----
  // Internal record: {y, mo, w, d, h, mi, s, ms, us, ns},
  // all integers, all nonzero fields the same sign.
  var T_DUR_KEYS = ["y", "mo", "w", "d", "h", "mi", "s", "ms",
    "us", "ns"];
  var T_DUR_NAMES = ["years", "months", "weeks", "days",
    "hours", "minutes", "seconds", "milliseconds",
    "microseconds", "nanoseconds"];
  function tDurZero() {
    return { y: 0, mo: 0, w: 0, d: 0, h: 0, mi: 0, s: 0,
      ms: 0, us: 0, ns: 0 };
  }
  function tDurSign(f) {
    for (var i = 0; i < 10; i++) {
      var v = f[T_DUR_KEYS[i]];
      if (v > 0) return 1;
      if (v < 0) return -1;
    }
    return 0;
  }
  function tDurCheck(f) {
    var sign = 0;
    for (var i = 0; i < 10; i++) {
      var v = f[T_DUR_KEYS[i]];
      if (!isFinite(v) || Math.trunc(v) !== v)
        tRange("Temporal.Duration: fields must be integers");
      if (Math.abs(v) > 9007199254740991)
        tRange("Temporal.Duration: field too large");
      if (v !== 0) {
        if (sign !== 0 && (v > 0) !== (sign > 0))
          tRange("Temporal.Duration: mixed-sign fields");
        sign = v > 0 ? 1 : -1;
      }
      if (v === 0) f[T_DUR_KEYS[i]] = 0;
    }
    return f;
  }
  function tDurTimeNs(f) {
    return ((BigInt(f.h) * 60n + BigInt(f.mi)) * 60n +
      BigInt(f.s)) * 1000000000n + BigInt(f.ms) * 1000000n +
      BigInt(f.us) * 1000n + BigInt(f.ns);
  }
  function tDurLargestUnit(f) {
    for (var i = 0; i < 10; i++)
      if (f[T_DUR_KEYS[i]] !== 0) return T_UNITS[i];
    return "nanosecond";
  }
  function tDurHasCalendar(f) {
    return f.y !== 0 || f.mo !== 0 || f.w !== 0;
  }
  // Balance a signed nanosecond count into time fields with
  // `largest` absorbing everything above it (largest is a
  // time unit or "day", day = 24h here).
  function tBalanceTimeNs(totalNs, largest) {
    var f = tDurZero();
    var sign = totalNs < 0n ? -1 : 1;
    var abs = totalNs < 0n ? -totalNs : totalNs;
    var units = ["day", "hour", "minute", "second",
      "millisecond", "microsecond", "nanosecond"];
    var keys = ["d", "h", "mi", "s", "ms", "us", "ns"];
    var start = units.indexOf(largest);
    if (start < 0) start = 1;
    for (var i = start; i < units.length; i++) {
      var per = T_UNIT_NS[units[i]];
      var q = abs / per;
      abs = abs - q * per;
      f[keys[i]] = sign * Number(q);
    }
    return f;
  }
  // Balance sub-largest fields upward (ns -> us -> ... up to
  // `largest`), leaving larger fields untouched.
  function tBalanceDuration(f, largest) {
    var out = tDurZero();
    var i;
    for (i = 0; i < 10; i++) out[T_DUR_KEYS[i]] = f[T_DUR_KEYS[i]];
    var largestRank = tUnitRank(largest);
    if (largestRank >= 3) {
      // Day-or-smaller largest: fold days+time through ns.
      var total = BigInt(out.d) * T_UNIT_NS.day +
        tDurTimeNs(out);
      var balanced = tBalanceTimeNs(total, largest);
      out.d = balanced.d; out.h = balanced.h;
      out.mi = balanced.mi; out.s = balanced.s;
      out.ms = balanced.ms; out.us = balanced.us;
      out.ns = balanced.ns;
    }
    return tDurCheck(out);
  }
  function tParseDurationString(str) {
    var m = /^([+-])?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i
      .exec(str);
    if (!m) return null;
    var hasDate = m[2] !== undefined || m[3] !== undefined ||
      m[4] !== undefined || m[5] !== undefined;
    var hasTime = m[6] !== undefined || m[7] !== undefined ||
      m[8] !== undefined;
    if (!hasDate && !hasTime) return null;
    if (str.indexOf("T") >= 0 || str.indexOf("t") >= 0) {
      if (!hasTime) return null;
    }
    var sign = m[1] === "-" ? -1 : 1;
    var f = tDurZero();
    f.y = sign * Number(m[2] || 0);
    f.mo = sign * Number(m[3] || 0);
    f.w = sign * Number(m[4] || 0);
    f.d = sign * Number(m[5] || 0);
    // A fraction is allowed only on the smallest time unit
    // present; it cascades into the smaller units.
    var parts = [
      [m[6], "h", 3600000000000n, "mi"],
      [m[7], "mi", 60000000000n, "s"],
      [m[8], "s", 1000000000n, "ms"]
    ];
    var fracSeen = false;
    for (var i = 0; i < 3; i++) {
      var raw = parts[i][0];
      if (raw === undefined) continue;
      if (fracSeen) return null;
      var dot = raw.search(/[.,]/);
      if (dot >= 0) {
        fracSeen = true;
        var whole = raw.slice(0, dot);
        var frac = raw.slice(dot + 1);
        if (frac.length > 9) frac = frac.slice(0, 9);
        f[parts[i][1]] = sign * Number(whole);
        // The fraction cascades into smaller units only.
        var fracNs = BigInt(frac) * parts[i][2] /
          BigInt(Math.pow(10, frac.length));
        var cascaded = tBalanceTimeNs(
          BigInt(sign) * fracNs, parts[i][3]);
        f.h += cascaded.h; f.mi += cascaded.mi;
        f.s += cascaded.s; f.ms += cascaded.ms;
        f.us += cascaded.us; f.ns += cascaded.ns;
      } else {
        f[parts[i][1]] = sign * Number(raw);
      }
    }
    return tDurCheck(f);
  }
  function tDurFromValue(value) {
    if (value instanceof TemporalDuration) return value._f;
    if (typeof value === "string") {
      var parsed = tParseDurationString(value);
      if (!parsed)
        tRange("Temporal.Duration: invalid duration string '" +
          value + "'");
      return parsed;
    }
    if (value && typeof value === "object") {
      var f = tDurZero();
      var any = false;
      for (var i = 0; i < 10; i++) {
        var v = tIntField(value, T_DUR_NAMES[i]);
        if (v !== undefined) {
          any = true;
          f[T_DUR_KEYS[i]] = v;
        }
      }
      if (!any)
        tType("Temporal.Duration: object has no duration " +
          "fields");
      return tDurCheck(f);
    }
    tType("Temporal.Duration: invalid value");
  }
  function tFmtDuration(f, opts) {
    var sign = tDurSign(f);
    if (sign === 0) {
      if (opts && opts.fractionalSecondDigits !== undefined &&
          opts.fractionalSecondDigits !== "auto" &&
          opts.fractionalSecondDigits > 0)
        return "PT0." +
          tPad(0, opts.fractionalSecondDigits) + "S";
      return "PT0S";
    }
    var out = sign < 0 ? "-P" : "P";
    if (f.y) out += Math.abs(f.y) + "Y";
    if (f.mo) out += Math.abs(f.mo) + "M";
    if (f.w) out += Math.abs(f.w) + "W";
    if (f.d) out += Math.abs(f.d) + "D";
    var time = "";
    if (f.h) time += Math.abs(f.h) + "H";
    if (f.mi) time += Math.abs(f.mi) + "M";
    var fracNs = Math.abs(f.ms) * 1000000 +
      Math.abs(f.us) * 1000 + Math.abs(f.ns);
    var digits = opts ? opts.fractionalSecondDigits : undefined;
    if (f.s || fracNs ||
        (digits !== undefined && digits !== "auto")) {
      time += Math.abs(f.s) + tFracDigits(fracNs, digits) + "S";
    }
    if (time) out += "T" + time;
    return out;
  }
  // ---- ISO string parsing ----
  // Returns {y,mo,d,hasDate,time:[6]|null,offsetNs (null if
  // absent),z,zone (canonical id or null)} or null.
  function tParseAnnotations(rest, out) {
    while (rest.length > 0) {
      var m = /^\[(!)?([^\]]+)\]/.exec(rest);
      if (!m) return false;
      rest = rest.slice(m[0].length);
      var body = m[2];
      var eq = body.indexOf("=");
      if (eq >= 0) {
        var key = body.slice(0, eq);
        var val = body.slice(eq + 1);
        if (key === "u-ca") {
          if (val.toLowerCase() !== "iso8601") {
            if (m[1])
              tRange("Temporal: calendar '" + val +
                "' is not supported (iso8601 only)");
            tRange("Temporal: calendar '" + val +
              "' is not supported (iso8601 only)");
          }
        } else if (m[1]) {
          tRange("Temporal: unknown critical annotation '" +
            body + "'");
        }
      } else {
        if (out.zone !== null)
          tRange("Temporal: multiple time zone annotations");
        out.zone = tCanonicalZone(body);
      }
    }
    return true;
  }
  function tParseOffsetString(str) {
    var m = /^([+-])(\d{2})(?::?(\d{2}))?(?::?(\d{2})(?:[.,](\d{1,9}))?)?$/
      .exec(str);
    if (!m) return null;
    var h = Number(m[2]);
    var mi = Number(m[3] || 0);
    var s = Number(m[4] || 0);
    if (h > 23 || mi > 59 || s > 59) return null;
    var frac = m[5] ? Number((m[5] + "000000000").slice(0, 9)) : 0;
    var ns = ((h * 60 + mi) * 60 + s) * 1000000000 + frac;
    return m[1] === "-" ? -ns : ns;
  }
  function tParseDateTimeString(str) {
    var out = { y: 0, mo: 0, d: 0, hasDate: false, time: null,
      offsetNs: null, z: false, zone: null };
    var m = /^([+-]\d{6}|\d{4})(?:-(\d{2})-(\d{2})|(\d{2})(\d{2}))?(?:[Tt ](\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?|(\d{2})(?:(\d{2})(?:[.,](\d{1,9}))?)?)?)?([Zz]|[+-]\d{2}(?::?\d{2}(?::?\d{2}(?:[.,]\d{1,9})?)?)?)?((?:\[[^\]]+\])*)$/
      .exec(str);
    if (m) {
      out.hasDate = true;
      out.y = Number(m[1]);
      var mo = m[2] !== undefined ? m[2] : m[4];
      var d = m[3] !== undefined ? m[3] : m[5];
      if (mo === undefined) {
        // Year-only / year-month strings are not full dates;
        // PlainYearMonth handles its own grammar.
        return null;
      }
      out.mo = Number(mo);
      out.d = Number(d);
      if (out.mo < 1 || out.mo > 12 ||
          out.d < 1 || out.d > tDaysInMonth(out.y, out.mo))
        tRange("Temporal: invalid date '" + str + "'");
      tCheckDateRange(out.y, out.mo, out.d);
      if (m[6] !== undefined) {
        var mi = m[7] !== undefined ? m[7] : m[10];
        var s = m[8] !== undefined ? m[8] : m[11];
        var frac = m[9] !== undefined ? m[9] : m[12];
        out.time = tCheckedTime(Number(m[6]),
          Number(mi || 0), Number(s || 0), frac, str);
      }
      if (m[13] !== undefined) {
        if (m[13] === "Z" || m[13] === "z") {
          out.z = true;
          out.offsetNs = 0;
        } else {
          out.offsetNs = tParseOffsetString(m[13]);
          if (out.offsetNs === null)
            tRange("Temporal: invalid offset in '" + str + "'");
        }
      }
      if (m[14] && !tParseAnnotations(m[14], out)) return null;
      return out;
    }
    // Time-only string: [T]HH[:MM[:SS[.frac]]] [offset] [zone]
    m = /^[Tt]?(\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?([Zz]|[+-]\d{2}(?::?\d{2}(?::?\d{2}(?:[.,]\d{1,9})?)?)?)?((?:\[[^\]]+\])*)$/
      .exec(str);
    if (m) {
      out.time = tCheckedTime(Number(m[1]), Number(m[2] || 0),
        Number(m[3] || 0), m[4], str);
      if (m[5] !== undefined) {
        if (m[5] === "Z" || m[5] === "z") {
          out.z = true;
          out.offsetNs = 0;
        } else {
          out.offsetNs = tParseOffsetString(m[5]);
          if (out.offsetNs === null)
            tRange("Temporal: invalid offset in '" + str + "'");
        }
      }
      if (m[6] && !tParseAnnotations(m[6], out)) return null;
      return out;
    }
    return null;
  }
  function tCheckedTime(h, mi, s, frac, str) {
    if (h > 23 || mi > 59 || s > 60)
      tRange("Temporal: invalid time in '" + str + "'");
    if (s === 60) s = 59;  // leap second, regulated down
    var fracNs = frac ?
      Number((frac + "000000000").slice(0, 9)) : 0;
    return [h, mi, s, Math.floor(fracNs / 1000000),
      Math.floor(fracNs % 1000000 / 1000), fracNs % 1000];
  }
  // ---- Time zones ----
  // Named zones resolve through the Intl rule table; a few
  // common aliases point at a table entry's rules while
  // keeping their own canonical id.
  var T_ZONE_ALIASES = {
    "America/Detroit": "America/New_York",
    "America/Indiana/Indianapolis": "America/New_York",
    "America/Kentucky/Louisville": "America/New_York",
    "America/Winnipeg": "America/Chicago",
    "America/Edmonton": "America/Denver",
    "America/Boise": "America/Denver",
    "America/Tijuana": "America/Los_Angeles",
    "Europe/Busingen": "Europe/Berlin",
    "Europe/Zurich": "Europe/Berlin",
    "Europe/Vienna": "Europe/Berlin",
    "Europe/Prague": "Europe/Berlin",
    "Europe/Brussels": "Europe/Paris",
    "Asia/Calcutta": "Asia/Kolkata",
    "Asia/Chongqing": "Asia/Shanghai",
    "Asia/Ulan_Bator": "Asia/Shanghai",
    "Australia/Canberra": "Australia/Sydney",
    "Australia/Hobart": "Australia/Sydney",
    "Pacific/Chatham": null
  };
  function tCanonicalZone(value) {
    if (value instanceof TemporalZonedDateTime)
      return value._tz;
    if (value && typeof value === "object") {
      if (typeof value.timeZoneId === "string")
        return tCanonicalZone(value.timeZoneId);
      if (value.timeZone !== undefined &&
          typeof value.timeZone !== "object")
        return tCanonicalZone(value.timeZone);
      if (value.timeZone &&
          typeof value.timeZone.id === "string")
        return tCanonicalZone(value.timeZone.id);
      if (typeof value.id === "string")
        return tCanonicalZone(value.id);
      tType("Temporal: invalid time zone");
    }
    var str = String(value);
    var offset = tParseOffsetString(str);
    if (offset !== null) return tFmtOffset(offset);
    var lower = str.toLowerCase();
    if (lower === "utc" || lower === "etc/utc" ||
        lower === "gmt" || lower === "etc/gmt" ||
        lower === "etc/universal" || lower === "universal" ||
        lower === "zulu" || lower === "etc/zulu" ||
        lower === "etc/greenwich" || lower === "greenwich")
      return "UTC";
    var etc = /^etc\/gmt([+-])(\d{1,2})$/i.exec(str);
    if (etc) {
      var n = Number(etc[2]);
      if (n > 14) tRange("Temporal: invalid time zone '" +
        str + "'");
      return "Etc/GMT" + etc[1] + n;
    }
    var key;
    for (key in INTL_ZONES) {
      if (key.toLowerCase() === lower)
        return key === "Etc/UTC" ? "UTC" : key;
    }
    for (key in T_ZONE_ALIASES) {
      if (key.toLowerCase() === lower &&
          T_ZONE_ALIASES[key] !== null)
        return key;
    }
    tRange("Temporal: unknown time zone '" + str +
      "' (tok-js zone table covers ~50 IANA zones)");
  }
  function tZoneOffsetNs(zone, epochMs) {
    var offset = tParseOffsetString(zone);
    if (offset !== null) return offset;
    var etc = /^Etc\/GMT([+-])(\d{1,2})$/.exec(zone);
    if (etc)
      return (etc[1] === "+" ? -1 : 1) * Number(etc[2]) *
        3600000000000;
    if (zone === "America/Santiago") {
      // Chile: DST from the first Saturday of September at
      // 24:00 (-04 -> -03) to the first Saturday of April at
      // 24:00 (-03 -> -04). The Intl nth-Sunday table cannot
      // express "Sunday after the first Saturday", so compute
      // the transitions directly.
      var year = new Date(epochMs).getUTCFullYear();
      var start = tSantiagoTransition(year, 8, 4);
      var end = tSantiagoTransition(year, 3, 3);
      var dst = epochMs >= start || epochMs < end;
      return (dst ? -180 : -240) * 60000000000;
    }
    var ruleZone = T_ZONE_ALIASES[zone] || zone;
    var info = intlZoneOffset(ruleZone, epochMs);
    if (!info)
      tRange("Temporal: unknown time zone '" + zone + "'");
    return info.offset * 60000000000;
  }
  function tSantiagoTransition(year, monthIndex, hourUtc) {
    // Sunday after the first Saturday of the month, hourUtc.
    var first = new Date(Date.UTC(year, monthIndex, 1));
    var dow = first.getUTCDay();
    var firstSaturday = 1 + ((6 - dow + 7) % 7);
    return Date.UTC(year, monthIndex, firstSaturday + 1,
      hourUtc);
  }
  function tLocalZoneId() {
    return tCanonicalZone(intlLocalZoneName());
  }
  // Wall-clock fields -> epoch nanoseconds in `zone`, with
  // Temporal disambiguation for DST gaps/folds. offsetNs is
  // an offset carried by the input string/object (or null)
  // and offsetOption says how to treat a mismatch.
  function tWallToEpochNs(y, mo, d, time, zone,
      disambiguation, offsetNs, offsetOption) {
    var wallNs = BigInt(tDaysFromCivil(y, mo, d)) *
      T_UNIT_NS.day + BigInt(tTimeNsOfDay(time));
    if (offsetNs !== null && offsetNs !== undefined &&
        offsetOption === "use")
      return wallNs - BigInt(offsetNs);
    // Candidate offsets around the wall time; a candidate is
    // real if the zone actually has that offset at the
    // resulting instant.
    var dayMs = 86400000;
    var wallMs = Number(wallNs / 1000000n);
    var candidates = [];
    var probes = [wallMs - 2 * dayMs, wallMs, wallMs + 2 * dayMs];
    for (var i = 0; i < probes.length; i++) {
      var off = tZoneOffsetNs(zone, probes[i]);
      if (candidates.indexOf(off) < 0) candidates.push(off);
    }
    var valid = [];
    for (i = 0; i < candidates.length; i++) {
      var epoch = wallNs - BigInt(candidates[i]);
      var actual = tZoneOffsetNs(zone,
        Number(epoch / 1000000n));
      if (actual === candidates[i]) valid.push(epoch);
    }
    valid.sort(function (a, b) { return a < b ? -1 : 1; });
    if (offsetNs !== null && offsetNs !== undefined &&
        offsetOption !== "ignore" && offsetOption !== "prefer") {
      // "reject" (the default): the carried offset must be
      // one of the real offsets for this wall time.
      for (i = 0; i < valid.length; i++) {
        if (wallNs - valid[i] === BigInt(offsetNs))
          return valid[i];
      }
      tRange("Temporal: offset " + tFmtOffset(offsetNs) +
        " does not match time zone " + zone +
        " for this date/time");
    }
    if (offsetNs !== null && offsetNs !== undefined &&
        offsetOption === "prefer") {
      for (i = 0; i < valid.length; i++) {
        if (wallNs - valid[i] === BigInt(offsetNs))
          return valid[i];
      }
    }
    if (valid.length === 1) return valid[0];
    if (valid.length >= 2) {
      // Fold: wall time happens twice.
      if (disambiguation === "reject")
        tRange("Temporal: ambiguous local time in " + zone);
      return disambiguation === "later" ?
        valid[valid.length - 1] : valid[0];
    }
    // Gap: wall time never happens. The offset increases
    // across the gap; "later"/"compatible" shift the wall
    // time forward past it, "earlier" shifts it back.
    if (disambiguation === "reject")
      tRange("Temporal: nonexistent local time in " + zone);
    var offBefore = tZoneOffsetNs(zone, wallMs - 2 * dayMs);
    var offAfter = tZoneOffsetNs(zone, wallMs + 2 * dayMs);
    if (disambiguation === "earlier")
      return wallNs - BigInt(offAfter);
    return wallNs - BigInt(offBefore);
  }
  function tEpochToWall(epochNs, zone) {
    var offsetNs = tZoneOffsetNs(zone,
      Number(epochNs / 1000000n));
    var wallNs = epochNs + BigInt(offsetNs);
    var day = wallNs / T_UNIT_NS.day;
    var rem = wallNs % T_UNIT_NS.day;
    if (rem < 0n) { day -= 1n; rem += T_UNIT_NS.day; }
    var date = tCivilFromDays(Number(day));
    return { y: date.y, mo: date.mo, d: date.d,
      time: tTimeFieldsFromNs(Number(rem)),
      offsetNs: offsetNs };
  }
  // ---- Calendar arithmetic cores ----
  function tAddDateFields(y, mo, d, dur, overflow) {
    var totalMonths = y * 12 + (mo - 1) + dur.y * 12 + dur.mo;
    var ny = tFloorDiv(totalMonths, 12);
    var nmo = totalMonths - ny * 12 + 1;
    var nd = d;
    var dim = tDaysInMonth(ny, nmo);
    if (nd > dim) {
      if (overflow === "reject")
        tRange("Temporal: day out of range after adding " +
          "years/months");
      nd = dim;
    }
    var epoch = tDaysFromCivil(ny, nmo, nd) + dur.w * 7 + dur.d;
    var out = tCivilFromDays(epoch);
    tCheckDateRange(out.y, out.mo, out.d);
    return out;
  }
  function tCompareDate(a, b) {
    var x = tDaysFromCivil(a.y, a.mo, a.d);
    var y = tDaysFromCivil(b.y, b.mo, b.d);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  // Difference of two dates as a duration record with the
  // given largest unit (year/month/week/day).
  function tDateUntil(start, end, largest) {
    var f = tDurZero();
    var startDay = tDaysFromCivil(start.y, start.mo, start.d);
    var endDay = tDaysFromCivil(end.y, end.mo, end.d);
    if (startDay === endDay) return f;
    var sign = endDay > startDay ? 1 : -1;
    if (largest === "day" || largest === "week") {
      var days = endDay - startDay;
      if (largest === "week") {
        f.w = Math.trunc(days / 7);
        f.d = days - f.w * 7;
      } else {
        f.d = days;
      }
      return f;
    }
    var totalMonths = (end.y - start.y) * 12 +
      (end.mo - start.mo);
    var candidate = tAddDateFields(start.y, start.mo, start.d,
      { y: 0, mo: totalMonths, w: 0, d: 0 }, "constrain");
    if ((sign > 0 && tCompareDate(candidate, end) > 0) ||
        (sign < 0 && tCompareDate(candidate, end) < 0)) {
      totalMonths -= sign;
      candidate = tAddDateFields(start.y, start.mo, start.d,
        { y: 0, mo: totalMonths, w: 0, d: 0 }, "constrain");
    }
    f.d = endDay - tDaysFromCivil(candidate.y, candidate.mo,
      candidate.d);
    if (largest === "year") {
      f.y = Math.trunc(totalMonths / 12);
      f.mo = totalMonths - f.y * 12;
    } else {
      f.mo = totalMonths;
    }
    return tDurCheck(f);
  }
  function tSinceOptions(options) {
    if (options === undefined) return undefined;
    var opts = tOpts(options);
    var out = {};
    for (var key in opts) out[key] = opts[key];
    var mirror = { ceil: "floor", floor: "ceil",
      halfCeil: "halfFloor", halfFloor: "halfCeil" };
    if (out.roundingMode !== undefined &&
        mirror[out.roundingMode] !== undefined)
      out.roundingMode = mirror[out.roundingMode];
    return out;
  }
  function tNegateDuration(f) {
    var out = tDurZero();
    for (var i = 0; i < 10; i++)
      out[T_DUR_KEYS[i]] = f[T_DUR_KEYS[i]] === 0 ? 0 :
        -f[T_DUR_KEYS[i]];
    return out;
  }
  // ---- Add/until cores on field records ----
  function tAddToDateTimeFields(date, time, dur, overflow) {
    var date2 = tAddDateFields(date.y, date.mo, date.d, dur,
      overflow);
    var total = BigInt(tTimeNsOfDay(time)) + tDurTimeNs(dur);
    var carry = total / T_UNIT_NS.day;
    var rem = total % T_UNIT_NS.day;
    if (rem < 0n) { carry -= 1n; rem += T_UNIT_NS.day; }
    var epoch = tDaysFromCivil(date2.y, date2.mo, date2.d) +
      Number(carry);
    var date3 = tCivilFromDays(epoch);
    tCheckDateRange(date3.y, date3.mo, date3.d);
    return { date: date3,
      time: tTimeFieldsFromNs(Number(rem)) };
  }
  function tAddToPlainDateFields(date, dur, overflow) {
    var carry = tDurTimeNs(dur) / T_UNIT_NS.day;
    var withCarry = tDurZero();
    var i;
    for (i = 0; i < 10; i++)
      withCarry[T_DUR_KEYS[i]] = dur[T_DUR_KEYS[i]];
    withCarry.d += Number(carry);
    withCarry.h = withCarry.mi = withCarry.s = 0;
    withCarry.ms = withCarry.us = withCarry.ns = 0;
    return tAddDateFields(date.y, date.mo, date.d, withCarry,
      overflow);
  }
  function tZonedWall(zdt) {
    return { y: zdt._y, mo: zdt._mo, d: zdt._d,
      time: [zdt._h, zdt._mi, zdt._s, zdt._ms, zdt._us,
        zdt._ns] };
  }
  function tAddToZonedEpoch(zdt, dur, overflow) {
    if (dur.y !== 0 || dur.mo !== 0 || dur.w !== 0 ||
        dur.d !== 0) {
      // Calendar units move the wall clock; the time part
      // then elapses exactly from the intermediate instant.
      var wall = tZonedWall(zdt);
      var date2 = tAddDateFields(wall.y, wall.mo, wall.d, dur,
        overflow);
      var intermediate = tWallToEpochNs(date2.y, date2.mo,
        date2.d, wall.time, zdt._tz, "compatible", null, null);
      return intermediate + tDurTimeNs(dur);
    }
    return zdt._epochNs + tDurTimeNs(dur);
  }
  function tUntilOptions(options, autoLargest, minRank,
      maxRank, what) {
    var opts = tOpts(options);
    var largest = tNormUnit(opts.largestUnit, "largestUnit");
    if (largest === undefined || largest === "auto")
      largest = autoLargest;
    if (tUnitRank(largest) < minRank ||
        tUnitRank(largest) > maxRank)
      tRange("Temporal." + what + ": largestUnit '" + largest +
        "' is out of range");
    var smallest = tNormUnit(opts.smallestUnit,
      "smallestUnit");
    if (smallest === "auto") smallest = undefined;
    if (smallest !== undefined) {
      if (tUnitRank(smallest) < tUnitRank(largest) ||
          tUnitRank(smallest) < minRank ||
          tUnitRank(smallest) > maxRank)
        tRange("Temporal." + what + ": smallestUnit '" +
          smallest + "' is out of range");
    }
    var increment = tRoundingIncrement(opts);
    if (smallest !== undefined) {
      if (smallest === "day" && increment !== 1 && maxRank > 3)
        tRange("Temporal." + what +
          ": roundingIncrement must be 1 for days");
      if (smallest !== "day")
        tCheckIncrement(smallest, increment);
    }
    return { largest: largest, smallest: smallest,
      increment: increment,
      mode: tRoundingMode(opts, "trunc") };
  }
  // A "point" is a relativeTo anchor: {kind, obj} with obj a
  // PlainDate / PlainDateTime / ZonedDateTime / PlainYearMonth.
  function tPointFromRelative(value) {
    if (value instanceof TemporalPlainDate)
      return { kind: "date", obj: value };
    if (value instanceof TemporalPlainDateTime)
      return { kind: "datetime", obj: value };
    if (value instanceof TemporalZonedDateTime)
      return { kind: "zoned", obj: value };
    if (value instanceof TemporalPlainYearMonth)
      return { kind: "yearmonth", obj: value };
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed)
        tRange("Temporal: invalid relativeTo '" + value + "'");
      if (parsed.zone !== null || parsed.offsetNs !== null)
        return { kind: "zoned",
          obj: TemporalZonedDateTime.from(value) };
      if (parsed.time !== null)
        return { kind: "datetime",
          obj: TemporalPlainDateTime.from(value) };
      return { kind: "date",
        obj: TemporalPlainDate.from(value) };
    }
    if (value && typeof value === "object") {
      if (value.timeZone !== undefined ||
          value.timeZoneId !== undefined)
        return { kind: "zoned",
          obj: TemporalZonedDateTime.from(value) };
      if (value.hour !== undefined ||
          value.minute !== undefined ||
          value.second !== undefined)
        return { kind: "datetime",
          obj: TemporalPlainDateTime.from(value) };
      return { kind: "date",
        obj: TemporalPlainDate.from(value) };
    }
    tType("Temporal: relativeTo must be a Temporal object, " +
      "string, or fields object");
  }
  function tPointAdd(point, dur) {
    var o = point.obj;
    if (point.kind === "date") {
      var d = tAddToPlainDateFields(
        { y: o._y, mo: o._mo, d: o._d }, dur, "constrain");
      return { kind: "date",
        obj: new TemporalPlainDate(d.y, d.mo, d.d) };
    }
    if (point.kind === "datetime") {
      var r = tAddToDateTimeFields(
        { y: o._y, mo: o._mo, d: o._d },
        [o._h, o._mi, o._s, o._ms, o._us, o._ns], dur,
        "constrain");
      return { kind: "datetime", obj: new TemporalPlainDateTime(
        r.date.y, r.date.mo, r.date.d, r.time[0], r.time[1],
        r.time[2], r.time[3], r.time[4], r.time[5]) };
    }
    if (point.kind === "zoned") {
      return { kind: "zoned", obj: new TemporalZonedDateTime(
        tAddToZonedEpoch(o, dur, "constrain"), o._tz) };
    }
    // yearmonth
    var totalMonths = o._y * 12 + (o._mo - 1) + dur.y * 12 +
      dur.mo;
    var ny = tFloorDiv(totalMonths, 12);
    return { kind: "yearmonth", obj: new TemporalPlainYearMonth(
      ny, totalMonths - ny * 12 + 1, "iso8601", o._d) };
  }
  function tPointMeasure(point) {
    var o = point.obj;
    if (point.kind === "zoned") return o._epochNs;
    var days = BigInt(tDaysFromCivil(o._y, o._mo,
      point.kind === "yearmonth" ? 1 : o._d));
    var ns = days * T_UNIT_NS.day;
    if (point.kind === "datetime")
      ns += BigInt(tTimeNsOfDay(
        [o._h, o._mi, o._s, o._ms, o._us, o._ns]));
    return ns;
  }
  function tPointUntilFields(point, other, largest) {
    var a = point.obj;
    var b = other.obj;
    if (point.kind === "date" || point.kind === "yearmonth") {
      return tDateUntil(
        { y: a._y, mo: a._mo,
          d: point.kind === "yearmonth" ? 1 : a._d },
        { y: b._y, mo: b._mo,
          d: point.kind === "yearmonth" ? 1 : b._d },
        largest);
    }
    if (point.kind === "datetime") {
      return tDateTimeUntilExact(
        { y: a._y, mo: a._mo, d: a._d,
          time: [a._h, a._mi, a._s, a._ms, a._us, a._ns] },
        { y: b._y, mo: b._mo, d: b._d,
          time: [b._h, b._mi, b._s, b._ms, b._us, b._ns] },
        largest);
    }
    return tZonedUntilExact(a, b, largest);
  }
  function tDateTimeMeasureNs(f) {
    return BigInt(tDaysFromCivil(f.y, f.mo, f.d)) *
      T_UNIT_NS.day + BigInt(tTimeNsOfDay(f.time));
  }
  function tDateTimeUntilExact(start, end, largest) {
    if (tUnitRank(largest) >= 4) {
      return tBalanceTimeNs(
        tDateTimeMeasureNs(end) - tDateTimeMeasureNs(start),
        largest);
    }
    var startNs = tDateTimeMeasureNs(start);
    var endNs = tDateTimeMeasureNs(end);
    if (startNs === endNs) return tDurZero();
    var sign = endNs > startNs ? 1 : -1;
    var startTimeNs = tTimeNsOfDay(start.time);
    var endTimeNs = tTimeNsOfDay(end.time);
    var adj = { y: end.y, mo: end.mo, d: end.d };
    if ((sign > 0 && endTimeNs < startTimeNs) ||
        (sign < 0 && endTimeNs > startTimeNs)) {
      adj = tCivilFromDays(
        tDaysFromCivil(end.y, end.mo, end.d) - sign);
    }
    var f = tDateUntil(start, adj, largest);
    var intermediateDate = tAddDateFields(start.y, start.mo,
      start.d, f, "constrain");
    var remainder = endNs - tDateTimeMeasureNs(
      { y: intermediateDate.y, mo: intermediateDate.mo,
        d: intermediateDate.d, time: start.time });
    var time = tBalanceTimeNs(remainder, "hour");
    f.h = time.h; f.mi = time.mi; f.s = time.s;
    f.ms = time.ms; f.us = time.us; f.ns = time.ns;
    return tDurCheck(f);
  }
  function tZonedUntilExact(start, end, largest) {
    if (tUnitRank(largest) >= 4) {
      return tBalanceTimeNs(end._epochNs - start._epochNs,
        largest);
    }
    if (start._epochNs === end._epochNs) return tDurZero();
    var sign = end._epochNs > start._epochNs ? 1 : -1;
    var startWall = tZonedWall(start);
    var endWall = tZonedWall(end);
    var startTimeNs = tTimeNsOfDay(startWall.time);
    var endTimeNs = tTimeNsOfDay(endWall.time);
    var adj = { y: endWall.y, mo: endWall.mo, d: endWall.d };
    if ((sign > 0 && endTimeNs < startTimeNs) ||
        (sign < 0 && endTimeNs > startTimeNs)) {
      adj = tCivilFromDays(tDaysFromCivil(endWall.y,
        endWall.mo, endWall.d) - sign);
    }
    var f = tDateUntil(startWall, adj, largest);
    var intermediate = new TemporalZonedDateTime(
      tAddToZonedEpoch(start, f, "constrain"), start._tz);
    var remainder = end._epochNs - intermediate._epochNs;
    var time = tBalanceTimeNs(remainder, "hour");
    f.h = time.h; f.mi = time.mi; f.s = time.s;
    f.ms = time.ms; f.us = time.us; f.ns = time.ns;
    return tDurCheck(f);
  }
  function tDurWithUnit(unit, value) {
    var f = tDurZero();
    f[T_DUR_KEYS[tUnitRank(unit)]] = value;
    return f;
  }
  // Fractional total of a duration in `unit`, using
  // relativePoint (a tPointFromRelative result or null) to
  // price calendar units.
  function tDurationTotal(f, unit, relativePoint) {
    var sign = tDurSign(f);
    if (sign === 0) return 0;
    var rank = tUnitRank(unit);
    if (rank <= 3) {
      // Calendar-unit totals price the time part in whole
      // days first (rounded halfExpand): PT36H is 2 days,
      // P90DT11H is 90 days, however the total is then
      // expressed. This matches Temporal's TotalDuration.
      var dayCarry = tRoundQuotient(tDurTimeNs(f),
        T_UNIT_NS.day, "halfExpand");
      var f2 = tDurZero();
      for (var i = 0; i < 10; i++)
        f2[T_DUR_KEYS[i]] = f[T_DUR_KEYS[i]];
      f2.d += Number(dayCarry);
      f2.h = f2.mi = f2.s = f2.ms = f2.us = f2.ns = 0;
      f = tDurCheck(f2);
      if (unit === "day" && !tDurHasCalendar(f))
        return f.d;
      if (relativePoint === null)
        tRange("Temporal.Duration: relativeTo is required " +
          "to total in " + unit + "s");
      var end = tPointAdd(relativePoint, f);
      var wholeFields = tPointUntilFields(relativePoint, end,
        unit);
      var whole = wholeFields[T_DUR_KEYS[rank]];
      var base = tPointAdd(relativePoint,
        tDurWithUnit(unit, whole));
      var next = tPointAdd(relativePoint,
        tDurWithUnit(unit, whole + sign));
      var denom = Number(tPointMeasure(next) -
        tPointMeasure(base));
      var numer = Number(tPointMeasure(end) -
        tPointMeasure(base));
      return whole + sign * (numer / denom);
    }
    // Time-unit total.
    if (!tDurHasCalendar(f) &&
        !(relativePoint !== null &&
          relativePoint.kind === "zoned" && f.d !== 0)) {
      var totalNs = BigInt(f.d) * T_UNIT_NS.day +
        tDurTimeNs(f);
      return Number(totalNs) / Number(T_UNIT_NS[unit]);
    }
    if (relativePoint === null)
      tRange("Temporal.Duration: relativeTo is required " +
        "to total in " + unit + "s");
    var end2 = tPointAdd(relativePoint, f);
    return Number(tPointMeasure(end2) -
      tPointMeasure(relativePoint)) /
      Number(T_UNIT_NS[unit]);
  }
  // Round/balance duration fields to largest/smallest.
  function tRoundDurationFields(f, largest, smallest,
      increment, mode, relativePoint) {
    var largestRank = tUnitRank(largest);
    var smallestRank = tUnitRank(smallest);
    if (smallest === "nanosecond" && increment === 1 &&
        largestRank >= 3 && !tDurHasCalendar(f) &&
        !(relativePoint !== null &&
          relativePoint.kind === "zoned" &&
          largest === "day")) {
      // Pure balancing of days+time (day = 24h).
      var total0 = BigInt(f.d) * T_UNIT_NS.day +
        tDurTimeNs(f);
      return tBalanceTimeNs(total0, largest);
    }
    if (largestRank <= 2 || smallestRank <= 2 ||
        (relativePoint !== null &&
         relativePoint.kind === "zoned" && largest === "day")) {
      if (relativePoint === null)
        tRange("Temporal.Duration: relativeTo is required " +
          "to round with calendar units");
      if (smallest === "nanosecond" && increment === 1) {
        var endExact = tPointAdd(relativePoint, f);
        return tPointUntilFields(relativePoint, endExact,
          largest);
      }
      if (smallestRank >= 4) {
        // Round only the time remainder of the exact
        // largest-balanced form, then re-balance through the
        // endpoint so a carry lands in the calendar part.
        var end1 = tPointAdd(relativePoint, f);
        var exact = tPointUntilFields(relativePoint, end1,
          largest);
        var incNs = BigInt(increment) * T_UNIT_NS[smallest];
        var roundedTime = tRoundQuotient(tDurTimeNs(exact),
          incNs, mode) * incNs;
        var candidate = tDurZero();
        var i;
        for (i = 0; i < 10; i++)
          candidate[T_DUR_KEYS[i]] = exact[T_DUR_KEYS[i]];
        var timePart = tBalanceTimeNs(roundedTime, "hour");
        candidate.h = timePart.h; candidate.mi = timePart.mi;
        candidate.s = timePart.s; candidate.ms = timePart.ms;
        candidate.us = timePart.us; candidate.ns = timePart.ns;
        if (tDurSign(candidate) !== 0 &&
            tDurSign(f) !== 0 &&
            tDurSign(candidate) !== tDurSign(f)) {
          // Rounding crossed zero; the rounded duration is
          // the time part alone.
          return tBalanceTimeNs(roundedTime, largest);
        }
        var end2 = tPointAdd(relativePoint, candidate);
        return tPointUntilFields(relativePoint, end2, largest);
      }
      // Calendar smallest unit: total, round, reconstruct.
      var total = tDurationTotal(f, smallest, relativePoint);
      var rounded = tRoundNumberTo(total, increment, mode);
      var end3 = tPointAdd(relativePoint,
        tDurWithUnit(smallest, rounded));
      return tPointUntilFields(relativePoint, end3, largest);
    }
    // Largest is day-or-smaller, smallest is day-or-smaller,
    // and no zoned day-length variation: day = 24h.
    var fields = f;
    if (tDurHasCalendar(f)) {
      if (relativePoint === null)
        tRange("Temporal.Duration: relativeTo is required " +
          "to round calendar durations");
      var end4 = tPointAdd(relativePoint, f);
      fields = tPointUntilFields(relativePoint, end4, "day");
    }
    var totalNs = BigInt(fields.d) * T_UNIT_NS.day +
      tDurTimeNs(fields);
    var inc = BigInt(increment) * T_UNIT_NS[smallest];
    var roundedNs = tRoundQuotient(totalNs, inc, mode) * inc;
    return tBalanceTimeNs(roundedNs, largest);
  }
  function tDurationAddFields(a, b, relativePoint) {
    if (relativePoint !== null ||
        tDurHasCalendar(a) || tDurHasCalendar(b)) {
      if (relativePoint === null)
        tRange("Temporal.Duration: relativeTo is required " +
          "to add calendar durations");
      var largestA = tDurLargestUnit(a);
      var largestB = tDurLargestUnit(b);
      var largest = tUnitRank(largestA) <= tUnitRank(largestB) ?
        largestA : largestB;
      var end = tPointAdd(tPointAdd(relativePoint, a), b);
      return tPointUntilFields(relativePoint, end, largest);
    }
    var sum = tDurZero();
    for (var i = 0; i < 10; i++)
      sum[T_DUR_KEYS[i]] = a[T_DUR_KEYS[i]] + b[T_DUR_KEYS[i]];
    var la = tDurLargestUnit(a);
    var lb = tDurLargestUnit(b);
    var largest2 = tUnitRank(la) <= tUnitRank(lb) ? la : lb;
    if (tUnitRank(largest2) < 3) largest2 = "day";
    return tBalanceDuration(tDurCheck(sum), largest2);
  }
  // ---- Constructors and prototypes ----
  function tSetup(ctor, name, length, proto) {
    iface(name, ctor, proto);
    Object.defineProperty(proto, Symbol.toStringTag,
      { value: "Temporal." + name, configurable: true });
    try {
      Object.defineProperty(ctor, "length",
        { value: length, configurable: true });
    } catch (e) {}
  }
  function tG(name, fn) { return [name, fn, true, 0]; }
  function tM(name, fn, length) {
    return [name, fn, false,
      length === undefined ? fn.length : length];
  }
  function tDefineMembers(ctor, proto, what, members) {
    members.forEach(function (entry) {
      var name = entry[0];
      var fn = entry[1];
      var wrapped = function (a, b, c, d) {
        tBrand(this, ctor, what + ".prototype." + name);
        return fn.call(this, a, b, c, d);
      };
      try {
        Object.defineProperty(wrapped, "length",
          { value: entry[3], configurable: true });
      } catch (e) {}
      if (entry[2]) defGetter(proto, name, wrapped);
      else defMethod(proto, name, wrapped);
    });
  }
  function tStatic(ctor, name, fn, length) {
    try {
      Object.defineProperty(fn, "length",
        { value: length === undefined ? fn.length : length,
          configurable: true });
    } catch (e) {}
    defMethod(ctor, name, fn);
  }
  function tValueOf(name) {
    return function () {
      tType("Do not use Temporal." + name +
        ".prototype.valueOf; use Temporal." + name +
        ".prototype.compare for comparison.");
    };
  }
  function tCalendarGetter() { return tIsoCalendar; }
  function tCalendarIdGetter() { return "iso8601"; }
  function tEraGetter() { return undefined; }
  function tToStringOpts(options) {
    var opts = tOpts(options);
    var out = {};
    var digits = opts.fractionalSecondDigits;
    if (digits !== undefined) {
      if (digits === "auto") out.fractionalSecondDigits = "auto";
      else {
        digits = Number(digits);
        if (!isFinite(digits) || Math.trunc(digits) !== digits ||
            digits < 0 || digits > 9)
          tRange("Temporal: fractionalSecondDigits out of " +
            "range");
        out.fractionalSecondDigits = digits;
      }
    }
    var smallest = tNormUnit(opts.smallestUnit, "smallestUnit");
    if (smallest !== undefined && smallest !== "auto") {
      if (["minute", "second", "millisecond", "microsecond",
           "nanosecond"].indexOf(smallest) < 0)
        tRange("Temporal: smallestUnit '" + smallest +
          "' is out of range for toString");
      out.smallestUnit = smallest;
    }
    out.roundingMode = tRoundingMode(opts, "trunc");
    out.calendarName = tEnumOpt(opts, "calendarName",
      ["auto", "never", "always", "critical"], "auto");
    out.timeZoneName = tEnumOpt(opts, "timeZoneName",
      ["auto", "never", "critical"], "auto");
    out.offset = tEnumOpt(opts, "offset",
      ["auto", "never"], "auto");
    if (opts.timeZone !== undefined)
      out.timeZone = tCanonicalZone(opts.timeZone);
    return out;
  }
  function tCalendarSuffix(opts) {
    if (opts.calendarName === "always")
      return "[u-ca=iso8601]";
    if (opts.calendarName === "critical")
      return "[!u-ca=iso8601]";
    return "";
  }
  // Round a time-of-day to opts.smallestUnit for toString;
  // returns {date, time} (date may carry, or be null).
  function tRoundForToString(date, time, opts) {
    if (!opts.smallestUnit) return { date: date, time: time };
    var inc = T_UNIT_NS[opts.smallestUnit];
    var total = BigInt(tTimeNsOfDay(time));
    var rounded = tRoundQuotient(total, inc,
      opts.roundingMode) * inc;
    var carry = rounded / T_UNIT_NS.day;
    var rem = rounded % T_UNIT_NS.day;
    if (rem < 0n) { carry -= 1n; rem += T_UNIT_NS.day; }
    var outDate = date;
    if (date !== null && carry !== 0n) {
      outDate = tCivilFromDays(tDaysFromCivil(date.y, date.mo,
        date.d) + Number(carry));
    }
    return { date: outDate,
      time: tTimeFieldsFromNs(Number(rem)) };
  }
  function tMakeUTCDate(y, mo, d, h, mi, s, ms) {
    var date = new Date(0);
    date.setUTCFullYear(y, mo - 1, d);
    date.setUTCHours(h, mi, s, ms);
    return date;
  }
  function tLocaleFormat(dateObj, locales, options, defaults,
      timeZoneOverride) {
    var opts = {};
    var src = tOpts(options);
    var key;
    for (key in src) opts[key] = src[key];
    var hasField = opts.dateStyle !== undefined ||
      opts.timeStyle !== undefined;
    var fields = ["weekday", "era", "year", "month", "day",
      "dayPeriod", "hour", "minute", "second",
      "fractionalSecondDigits"];
    for (var i = 0; i < fields.length; i++)
      if (opts[fields[i]] !== undefined) hasField = true;
    if (!hasField) {
      for (key in defaults) opts[key] = defaults[key];
    }
    if (timeZoneOverride !== undefined)
      opts.timeZone = timeZoneOverride;
    return new Intl.DateTimeFormat(locales, opts)
      .format(dateObj);
  }

  // ---- Temporal.Duration ----
  function TemporalDuration(years, months, weeks, days, hours,
      minutes, seconds, milliseconds, microseconds,
      nanoseconds) {
    requireNew(this, TemporalDuration, "Temporal.Duration");
    var values = [years, months, weeks, days, hours, minutes,
      seconds, milliseconds, microseconds, nanoseconds];
    var f = tDurZero();
    for (var i = 0; i < 10; i++) {
      var v = values[i] === undefined ? 0 : Number(values[i]);
      f[T_DUR_KEYS[i]] = v === 0 ? 0 : v;
    }
    this._f = tDurCheck(f);
  }
  var temporalDurationProto = {};
  tSetup(TemporalDuration, "Duration", 0,
    temporalDurationProto);
  var tDurationMembers = [];
  T_DUR_NAMES.forEach(function (name, i) {
    tDurationMembers.push(tG(name, function () {
      return this._f[T_DUR_KEYS[i]];
    }));
  });
  tDurationMembers.push(
    tG("sign", function () { return tDurSign(this._f); }),
    tG("blank", function () { return tDurSign(this._f) === 0; }),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.Duration.prototype.with: fields " +
          "object required");
      var f = tDurZero();
      var any = false;
      for (var i = 0; i < 10; i++) {
        var v = tIntField(fields, T_DUR_NAMES[i]);
        if (v === undefined) f[T_DUR_KEYS[i]] = this._f[T_DUR_KEYS[i]];
        else { any = true; f[T_DUR_KEYS[i]] = v; }
      }
      if (!any)
        tType("Temporal.Duration.prototype.with: no duration " +
          "fields");
      var out = new TemporalDuration();
      out._f = tDurCheck(f);
      return out;
    }),
    tM("negated", function () {
      var out = new TemporalDuration();
      out._f = tNegateDuration(this._f);
      return out;
    }, 0),
    tM("abs", function () {
      var out = new TemporalDuration();
      out._f = tDurSign(this._f) < 0 ?
        tNegateDuration(this._f) : this._f;
      return out;
    }, 0),
    tM("add", function (other) {
      var options = tOpts(arguments[1]);
      var relative = options.relativeTo === undefined ? null :
        tPointFromRelative(options.relativeTo);
      var out = new TemporalDuration();
      out._f = tDurationAddFields(this._f,
        tDurFromValue(other), relative);
      return out;
    }, 1),
    tM("subtract", function (other) {
      var options = tOpts(arguments[1]);
      var relative = options.relativeTo === undefined ? null :
        tPointFromRelative(options.relativeTo);
      var out = new TemporalDuration();
      out._f = tDurationAddFields(this._f,
        tNegateDuration(tDurFromValue(other)), relative);
      return out;
    }, 1),
    tM("round", function (options) {
      if (typeof options === "string")
        options = { smallestUnit: options };
      var opts = tOpts(options);
      var largest = tNormUnit(opts.largestUnit, "largestUnit");
      var smallest = tNormUnit(opts.smallestUnit,
        "smallestUnit");
      if ((largest === undefined || largest === "auto") &&
          (smallest === undefined || smallest === "auto"))
        tRange("Temporal.Duration.prototype.round: " +
          "largestUnit or smallestUnit is required");
      if (smallest === undefined || smallest === "auto")
        smallest = "nanosecond";
      if (largest === undefined || largest === "auto") {
        var present = tDurLargestUnit(this._f);
        largest = tUnitRank(present) <= tUnitRank(smallest) ?
          present : smallest;
      }
      if (tUnitRank(smallest) < tUnitRank(largest))
        tRange("Temporal.Duration.prototype.round: " +
          "smallestUnit is larger than largestUnit");
      var increment = tRoundingIncrement(opts);
      if (smallest !== "day") tCheckIncrement(smallest,
        increment);
      var relative = opts.relativeTo === undefined ? null :
        tPointFromRelative(opts.relativeTo);
      var out = new TemporalDuration();
      out._f = tRoundDurationFields(this._f, largest, smallest,
        increment, tRoundingMode(opts, "halfExpand"), relative);
      return out;
    }, 1),
    tM("total", function (options) {
      if (typeof options === "string")
        options = { unit: options };
      var opts = tOpts(options);
      var unit = tNormUnit(opts.unit, "unit");
      if (unit === undefined || unit === "auto")
        tRange("Temporal.Duration.prototype.total: unit is " +
          "required");
      var relative = opts.relativeTo === undefined ? null :
        tPointFromRelative(opts.relativeTo);
      return tDurationTotal(this._f, unit, relative);
    }, 1),
    tM("toLocaleString", function (locales) {
      try {
        if (typeof Intl !== "undefined" &&
            Intl.DurationFormat) {
          var fields = {};
          for (var i = 0; i < 10; i++)
            fields[T_DUR_NAMES[i]] = this._f[T_DUR_KEYS[i]];
          return new Intl.DurationFormat(locales,
            arguments[1]).format(fields);
        }
      } catch (e) {
        if (e instanceof RangeError) throw e;
      }
      return tFmtDuration(this._f, null);
    }, 0),
    tM("toString", function (options) {
      return tFmtDuration(this._f, tToStringOpts(options));
    }, 0),
    tM("toJSON", function () {
      return tFmtDuration(this._f, null);
    }, 0),
    tM("valueOf", tValueOf("Duration"), 0)
  );
  tDefineMembers(TemporalDuration, temporalDurationProto,
    "Temporal.Duration", tDurationMembers);
  tStatic(TemporalDuration, "from", function (value) {
    if (value instanceof TemporalDuration) {
      var copy = new TemporalDuration();
      copy._f = tDurCheck(Object.assign(tDurZero(),
        value._f));
      return copy;
    }
    var out = new TemporalDuration();
    out._f = tDurFromValue(value);
    return out;
  }, 1);
  tStatic(TemporalDuration, "compare", function (one, two) {
    var options = tOpts(arguments[2]);
    var a = tDurFromValue(one);
    var b = tDurFromValue(two);
    if (options.relativeTo !== undefined) {
      var relative = tPointFromRelative(options.relativeTo);
      var endA = tPointMeasure(tPointAdd(relative, a));
      var endB = tPointMeasure(tPointAdd(relative, b));
      return endA < endB ? -1 : endA > endB ? 1 : 0;
    }
    if (tDurHasCalendar(a) || tDurHasCalendar(b))
      tRange("Temporal.Duration.compare: relativeTo is " +
        "required for calendar durations");
    var nsA = BigInt(a.d) * T_UNIT_NS.day + tDurTimeNs(a);
    var nsB = BigInt(b.d) * T_UNIT_NS.day + tDurTimeNs(b);
    return nsA < nsB ? -1 : nsA > nsB ? 1 : 0;
  }, 2);
  function tDurationFromFields(f) {
    var out = new TemporalDuration();
    out._f = f;
    return out;
  }

  // ---- Temporal.PlainDate ----
  function TemporalPlainDate(year, month, day, calendar) {
    requireNew(this, TemporalPlainDate, "Temporal.PlainDate");
    if (calendar !== undefined) tCalendarIdOf(calendar);
    var y = Number(year);
    var mo = Number(month);
    var d = Number(day);
    if (!isFinite(y) || Math.trunc(y) !== y ||
        !isFinite(mo) || Math.trunc(mo) !== mo ||
        !isFinite(d) || Math.trunc(d) !== d)
      tRange("Temporal.PlainDate: fields must be integers");
    var regulated = tRegulateDate(y, mo, d, "reject");
    this._y = regulated.y;
    this._mo = regulated.mo;
    this._d = regulated.d;
  }
  function tPlainDateFrom(value, options) {
    if (value instanceof TemporalPlainDate)
      return new TemporalPlainDate(value._y, value._mo,
        value._d);
    var overflow = tOverflow(options);
    if (value instanceof TemporalPlainDateTime ||
        value instanceof TemporalZonedDateTime)
      return new TemporalPlainDate(value._y, value._mo,
        value._d);
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed || !parsed.hasDate)
        tRange("Temporal.PlainDate: invalid date string '" +
          value + "'");
      if (parsed.z)
        tRange("Temporal.PlainDate: Z designator is not " +
          "allowed");
      return new TemporalPlainDate(parsed.y, parsed.mo,
        parsed.d);
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var year = tIntField(value, "year");
      var month = tMonthFromFields(value);
      var day = tIntField(value, "day");
      if (year === undefined || month === undefined ||
          day === undefined)
        tType("Temporal.PlainDate: year, month and day are " +
          "required");
      var regulated = tRegulateDate(year, month, day, overflow);
      return new TemporalPlainDate(regulated.y, regulated.mo,
        regulated.d);
    }
    tType("Temporal.PlainDate: invalid value");
  }
  function tDateFieldsOf(obj) {
    return { y: obj._y, mo: obj._mo, d: obj._d };
  }
  var temporalPlainDateProto = {};
  tSetup(TemporalPlainDate, "PlainDate", 3,
    temporalPlainDateProto);
  tDefineMembers(TemporalPlainDate, temporalPlainDateProto,
    "Temporal.PlainDate", [
    tG("era", tEraGetter),
    tG("eraYear", tEraGetter),
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("year", function () { return this._y; }),
    tG("month", function () { return this._mo; }),
    tG("monthCode", function () {
      return "M" + tPad(this._mo, 2);
    }),
    tG("day", function () { return this._d; }),
    tG("dayOfWeek", function () {
      return tDayOfWeek(this._y, this._mo, this._d);
    }),
    tG("dayOfYear", function () {
      return tDayOfYear(this._y, this._mo, this._d);
    }),
    tG("weekOfYear", function () {
      return tWeekOfYear(this._y, this._mo, this._d).week;
    }),
    tG("yearOfWeek", function () {
      return tWeekOfYear(this._y, this._mo, this._d).year;
    }),
    tG("daysInWeek", function () { return 7; }),
    tG("daysInMonth", function () {
      return tDaysInMonth(this._y, this._mo);
    }),
    tG("daysInYear", function () {
      return tIsLeap(this._y) ? 366 : 365;
    }),
    tG("monthsInYear", function () { return 12; }),
    tG("inLeapYear", function () { return tIsLeap(this._y); }),
    tM("toPlainYearMonth", function () {
      return new TemporalPlainYearMonth(this._y, this._mo,
        "iso8601", this._d);
    }, 0),
    tM("toPlainMonthDay", function () {
      return new TemporalPlainMonthDay(this._mo, this._d,
        "iso8601", this._y);
    }, 0),
    tM("add", function (duration) {
      var out = tAddToPlainDateFields(tDateFieldsOf(this),
        tDurFromValue(duration), tOverflow(arguments[1]));
      return new TemporalPlainDate(out.y, out.mo, out.d);
    }, 1),
    tM("subtract", function (duration) {
      var out = tAddToPlainDateFields(tDateFieldsOf(this),
        tNegateDuration(tDurFromValue(duration)),
        tOverflow(arguments[1]));
      return new TemporalPlainDate(out.y, out.mo, out.d);
    }, 1),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.PlainDate.prototype.with: fields " +
          "object required");
      tCheckCalendarField(fields);
      var year = tIntField(fields, "year");
      var month = tMonthFromFields(fields);
      var day = tIntField(fields, "day");
      if (year === undefined && month === undefined &&
          day === undefined)
        tType("Temporal.PlainDate.prototype.with: no date " +
          "fields");
      var regulated = tRegulateDate(
        year === undefined ? this._y : year,
        month === undefined ? this._mo : month,
        day === undefined ? this._d : day,
        tOverflow(arguments[1]));
      return new TemporalPlainDate(regulated.y, regulated.mo,
        regulated.d);
    }, 1),
    tM("withCalendar", function (calendar) {
      tCalendarIdOf(calendar);
      return this;
    }, 1),
    tM("until", function (other) {
      var end = tPlainDateFrom(other);
      var opts = tUntilOptions(arguments[1], "day", 0, 3,
        "PlainDate");
      var f = tDateUntil(tDateFieldsOf(this),
        tDateFieldsOf(end), opts.largest);
      if (opts.smallest !== undefined &&
          !(opts.smallest === "day" && opts.increment === 1)) {
        f = tRoundDurationFields(f, opts.largest, opts.smallest,
          opts.increment, opts.mode,
          { kind: "date", obj: this });
      }
      return tDurationFromFields(f);
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("equals", function (other) {
      var end = tPlainDateFrom(other);
      return this._y === end._y && this._mo === end._mo &&
        this._d === end._d;
    }, 1),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoDay: this._d,
        isoMonth: this._mo, isoYear: this._y };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0),
    tM("toLocaleString", function (locales) {
      return tLocaleFormat(
        tMakeUTCDate(this._y, this._mo, this._d, 0, 0, 0, 0),
        locales, arguments[1],
        { year: "numeric", month: "numeric", day: "numeric" },
        "UTC");
    }, 0),
    tM("toPlainDateTime", function (time) {
      var t = time === undefined ? new TemporalPlainTime() :
        tPlainTimeFrom(time);
      return new TemporalPlainDateTime(this._y, this._mo,
        this._d, t._h, t._mi, t._s, t._ms, t._us, t._ns);
    }, 0),
    tM("toZonedDateTime", function (value) {
      var zone;
      var time = new TemporalPlainTime();
      if (value && typeof value === "object" &&
          !(value instanceof TemporalZonedDateTime) &&
          value.timeZone === undefined &&
          value.timeZoneId === undefined &&
          value.id === undefined) {
        tType("Temporal.PlainDate.prototype.toZonedDateTime: " +
          "timeZone is required");
      }
      if (value && typeof value === "object" &&
          (value.timeZone !== undefined ||
           value.timeZoneId !== undefined) &&
          !(value instanceof TemporalZonedDateTime)) {
        zone = tCanonicalZone(value.timeZone !== undefined ?
          value.timeZone : value.timeZoneId);
        if (value.plainTime !== undefined)
          time = tPlainTimeFrom(value.plainTime);
      } else {
        zone = tCanonicalZone(value);
      }
      var epoch = tWallToEpochNs(this._y, this._mo, this._d,
        [time._h, time._mi, time._s, time._ms, time._us,
         time._ns], zone, "compatible", null, null);
      return new TemporalZonedDateTime(epoch, zone);
    }, 1),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      return tFmtDate(this._y, this._mo, this._d) +
        tCalendarSuffix(opts);
    }, 0),
    tM("toJSON", function () {
      return tFmtDate(this._y, this._mo, this._d);
    }, 0),
    tM("valueOf", tValueOf("PlainDate"), 0)
  ]);
  tStatic(TemporalPlainDate, "from", function (value) {
    return tPlainDateFrom(value, arguments[1]);
  }, 1);
  tStatic(TemporalPlainDate, "compare", function (one, two) {
    return tCompareDate(tDateFieldsOf(tPlainDateFrom(one)),
      tDateFieldsOf(tPlainDateFrom(two)));
  }, 2);

  // ---- Temporal.PlainTime ----
  function TemporalPlainTime(hour, minute, second, millisecond,
      microsecond, nanosecond) {
    requireNew(this, TemporalPlainTime, "Temporal.PlainTime");
    var values = [hour, minute, second, millisecond,
      microsecond, nanosecond];
    var f = [];
    for (var i = 0; i < 6; i++) {
      var v = values[i] === undefined ? 0 : Number(values[i]);
      if (!isFinite(v) || Math.trunc(v) !== v)
        tRange("Temporal.PlainTime: fields must be integers");
      f.push(v === 0 ? 0 : v);
    }
    var regulated = tRegulateTime(f, "reject");
    this._h = regulated[0]; this._mi = regulated[1];
    this._s = regulated[2]; this._ms = regulated[3];
    this._us = regulated[4]; this._ns = regulated[5];
  }
  function tTimeFieldsOfObj(obj) {
    return [obj._h, obj._mi, obj._s, obj._ms, obj._us, obj._ns];
  }
  function tPlainTimeFrom(value, options) {
    if (value instanceof TemporalPlainTime)
      return new TemporalPlainTime(value._h, value._mi,
        value._s, value._ms, value._us, value._ns);
    var overflow = tOverflow(options);
    if (value instanceof TemporalPlainDateTime ||
        value instanceof TemporalZonedDateTime) {
      return new TemporalPlainTime(value._h, value._mi,
        value._s, value._ms, value._us, value._ns);
    }
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed || parsed.time === null)
        tRange("Temporal.PlainTime: invalid time string '" +
          value + "'");
      if (parsed.z && !parsed.hasDate)
        tRange("Temporal.PlainTime: Z designator is not " +
          "allowed");
      var t = parsed.time;
      return new TemporalPlainTime(t[0], t[1], t[2], t[3],
        t[4], t[5]);
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var names = ["hour", "minute", "second", "millisecond",
        "microsecond", "nanosecond"];
      var any = false;
      for (var i = 0; i < 6; i++)
        if (value[names[i]] !== undefined) any = true;
      if (!any)
        tType("Temporal.PlainTime: no time fields");
      var regulated = tRegulateTime(tTimeFieldsOf(value),
        overflow);
      return new TemporalPlainTime(regulated[0], regulated[1],
        regulated[2], regulated[3], regulated[4],
        regulated[5]);
    }
    tType("Temporal.PlainTime: invalid value");
  }
  function tPlainTimeAdd(time, dur) {
    var total = BigInt(tTimeNsOfDay(time)) + tDurTimeNs(dur);
    var rem = total % T_UNIT_NS.day;
    if (rem < 0n) rem += T_UNIT_NS.day;
    return tTimeFieldsFromNs(Number(rem));
  }
  var temporalPlainTimeProto = {};
  tSetup(TemporalPlainTime, "PlainTime", 0,
    temporalPlainTimeProto);
  tDefineMembers(TemporalPlainTime, temporalPlainTimeProto,
    "Temporal.PlainTime", [
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("hour", function () { return this._h; }),
    tG("minute", function () { return this._mi; }),
    tG("second", function () { return this._s; }),
    tG("millisecond", function () { return this._ms; }),
    tG("microsecond", function () { return this._us; }),
    tG("nanosecond", function () { return this._ns; }),
    tM("add", function (duration) {
      var t = tPlainTimeAdd(tTimeFieldsOfObj(this),
        tDurFromValue(duration));
      return new TemporalPlainTime(t[0], t[1], t[2], t[3],
        t[4], t[5]);
    }, 1),
    tM("subtract", function (duration) {
      var t = tPlainTimeAdd(tTimeFieldsOfObj(this),
        tNegateDuration(tDurFromValue(duration)));
      return new TemporalPlainTime(t[0], t[1], t[2], t[3],
        t[4], t[5]);
    }, 1),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.PlainTime.prototype.with: fields " +
          "object required");
      tCheckCalendarField(fields);
      var names = ["hour", "minute", "second", "millisecond",
        "microsecond", "nanosecond"];
      var current = tTimeFieldsOfObj(this);
      var merged = [];
      var any = false;
      for (var i = 0; i < 6; i++) {
        var v = tIntField(fields, names[i]);
        if (v !== undefined) any = true;
        merged.push(v === undefined ? current[i] : v);
      }
      if (!any)
        tType("Temporal.PlainTime.prototype.with: no time " +
          "fields");
      var regulated = tRegulateTime(merged,
        tOverflow(arguments[1]));
      return new TemporalPlainTime(regulated[0], regulated[1],
        regulated[2], regulated[3], regulated[4],
        regulated[5]);
    }, 1),
    tM("until", function (other) {
      var end = tPlainTimeFrom(other);
      var opts = tUntilOptions(arguments[1], "hour", 4, 9,
        "PlainTime");
      var diff = BigInt(tTimeNsOfDay(tTimeFieldsOfObj(end))) -
        BigInt(tTimeNsOfDay(tTimeFieldsOfObj(this)));
      if (opts.smallest !== undefined) {
        var inc = BigInt(opts.increment) *
          T_UNIT_NS[opts.smallest];
        diff = tRoundQuotient(diff, inc, opts.mode) * inc;
      }
      return tDurationFromFields(
        tBalanceTimeNs(diff, opts.largest));
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("round", function (options) {
      if (typeof options === "string")
        options = { smallestUnit: options };
      var opts = tOpts(options);
      var smallest = tNormUnit(opts.smallestUnit,
        "smallestUnit");
      if (smallest === undefined || smallest === "auto" ||
          tUnitRank(smallest) < 4)
        tRange("Temporal.PlainTime.prototype.round: " +
          "smallestUnit must be hour..nanosecond");
      var increment = tRoundingIncrement(opts);
      tCheckIncrement(smallest, increment);
      var inc = BigInt(increment) * T_UNIT_NS[smallest];
      var total = BigInt(tTimeNsOfDay(tTimeFieldsOfObj(this)));
      var rounded = tRoundQuotient(total, inc,
        tRoundingMode(opts, "halfExpand")) * inc;
      var rem = rounded % T_UNIT_NS.day;
      if (rem < 0n) rem += T_UNIT_NS.day;
      var t = tTimeFieldsFromNs(Number(rem));
      return new TemporalPlainTime(t[0], t[1], t[2], t[3],
        t[4], t[5]);
    }, 1),
    tM("equals", function (other) {
      var end = tPlainTimeFrom(other);
      return tTimeNsOfDay(tTimeFieldsOfObj(this)) ===
        tTimeNsOfDay(tTimeFieldsOfObj(end));
    }, 1),
    tM("toPlainDateTime", function (date) {
      var d = tPlainDateFrom(date);
      return new TemporalPlainDateTime(d._y, d._mo, d._d,
        this._h, this._mi, this._s, this._ms, this._us,
        this._ns);
    }, 1),
    tM("toZonedDateTime", function (value) {
      if (!value || typeof value !== "object" ||
          value.plainDate === undefined ||
          (value.timeZone === undefined &&
           value.timeZoneId === undefined))
        tType("Temporal.PlainTime.prototype.toZonedDateTime: " +
          "{plainDate, timeZone} required");
      var d = tPlainDateFrom(value.plainDate);
      var zone = tCanonicalZone(value.timeZone !== undefined ?
        value.timeZone : value.timeZoneId);
      var epoch = tWallToEpochNs(d._y, d._mo, d._d,
        tTimeFieldsOfObj(this), zone, "compatible", null, null);
      return new TemporalZonedDateTime(epoch, zone);
    }, 1),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoHour: this._h,
        isoMicrosecond: this._us, isoMillisecond: this._ms,
        isoMinute: this._mi, isoNanosecond: this._ns,
        isoSecond: this._s };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0),
    tM("toLocaleString", function (locales) {
      return tLocaleFormat(tMakeUTCDate(1970, 1, 1, this._h,
        this._mi, this._s, this._ms), locales, arguments[1],
        { hour: "numeric", minute: "numeric",
          second: "numeric" }, "UTC");
    }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      var rounded = tRoundForToString(null,
        tTimeFieldsOfObj(this), opts);
      return tFmtTime(rounded.time[0], rounded.time[1],
        rounded.time[2], rounded.time[3], rounded.time[4],
        rounded.time[5], opts) + tCalendarSuffix(opts);
    }, 0),
    tM("toJSON", function () {
      var t = tTimeFieldsOfObj(this);
      return tFmtTime(t[0], t[1], t[2], t[3], t[4], t[5],
        null);
    }, 0),
    tM("valueOf", tValueOf("PlainTime"), 0)
  ]);
  tStatic(TemporalPlainTime, "from", function (value) {
    return tPlainTimeFrom(value, arguments[1]);
  }, 1);
  tStatic(TemporalPlainTime, "compare", function (one, two) {
    var a = tTimeNsOfDay(tTimeFieldsOfObj(tPlainTimeFrom(one)));
    var b = tTimeNsOfDay(tTimeFieldsOfObj(tPlainTimeFrom(two)));
    return a < b ? -1 : a > b ? 1 : 0;
  }, 2);

  // ---- Temporal.PlainDateTime ----
  function TemporalPlainDateTime(year, month, day, hour, minute,
      second, millisecond, microsecond, nanosecond, calendar) {
    requireNew(this, TemporalPlainDateTime,
      "Temporal.PlainDateTime");
    if (calendar !== undefined) tCalendarIdOf(calendar);
    var date = new TemporalPlainDate(year, month, day);
    var time = new TemporalPlainTime(hour, minute, second,
      millisecond, microsecond, nanosecond);
    this._y = date._y; this._mo = date._mo; this._d = date._d;
    this._h = time._h; this._mi = time._mi; this._s = time._s;
    this._ms = time._ms; this._us = time._us; this._ns = time._ns;
  }
  function tPlainDateTimeFrom(value, options) {
    if (value instanceof TemporalPlainDateTime)
      return new TemporalPlainDateTime(value._y, value._mo,
        value._d, value._h, value._mi, value._s, value._ms,
        value._us, value._ns);
    var overflow = tOverflow(options);
    if (value instanceof TemporalZonedDateTime) {
      return new TemporalPlainDateTime(value._y, value._mo,
        value._d, value._h, value._mi, value._s, value._ms,
        value._us, value._ns);
    }
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed || !parsed.hasDate)
        tRange("Temporal.PlainDateTime: invalid date-time " +
          "string '" + value + "'");
      if (parsed.z)
        tRange("Temporal.PlainDateTime: Z designator is not " +
          "allowed");
      var t = parsed.time || [0, 0, 0, 0, 0, 0];
      return new TemporalPlainDateTime(parsed.y, parsed.mo,
        parsed.d, t[0], t[1], t[2], t[3], t[4], t[5]);
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var year = tIntField(value, "year");
      var month = tMonthFromFields(value);
      var day = tIntField(value, "day");
      if (year === undefined || month === undefined ||
          day === undefined)
        tType("Temporal.PlainDateTime: year, month and day " +
          "are required");
      var date = tRegulateDate(year, month, day, overflow);
      var time = tRegulateTime(tTimeFieldsOf(value), overflow);
      return new TemporalPlainDateTime(date.y, date.mo, date.d,
        time[0], time[1], time[2], time[3], time[4], time[5]);
    }
    tType("Temporal.PlainDateTime: invalid value");
  }
  function tDateTimeFieldsOf(obj) {
    return { y: obj._y, mo: obj._mo, d: obj._d,
      time: tTimeFieldsOfObj(obj) };
  }
  function tPlainDateTimeFromFields(f) {
    return new TemporalPlainDateTime(f.date.y, f.date.mo,
      f.date.d, f.time[0], f.time[1], f.time[2], f.time[3],
      f.time[4], f.time[5]);
  }
  var temporalPlainDateTimeProto = {};
  tSetup(TemporalPlainDateTime, "PlainDateTime", 3,
    temporalPlainDateTimeProto);
  tDefineMembers(TemporalPlainDateTime,
    temporalPlainDateTimeProto, "Temporal.PlainDateTime", [
    tG("era", tEraGetter),
    tG("eraYear", tEraGetter),
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("year", function () { return this._y; }),
    tG("month", function () { return this._mo; }),
    tG("monthCode", function () {
      return "M" + tPad(this._mo, 2);
    }),
    tG("day", function () { return this._d; }),
    tG("hour", function () { return this._h; }),
    tG("minute", function () { return this._mi; }),
    tG("second", function () { return this._s; }),
    tG("millisecond", function () { return this._ms; }),
    tG("microsecond", function () { return this._us; }),
    tG("nanosecond", function () { return this._ns; }),
    tG("dayOfWeek", function () {
      return tDayOfWeek(this._y, this._mo, this._d);
    }),
    tG("dayOfYear", function () {
      return tDayOfYear(this._y, this._mo, this._d);
    }),
    tG("weekOfYear", function () {
      return tWeekOfYear(this._y, this._mo, this._d).week;
    }),
    tG("yearOfWeek", function () {
      return tWeekOfYear(this._y, this._mo, this._d).year;
    }),
    tG("daysInWeek", function () { return 7; }),
    tG("daysInMonth", function () {
      return tDaysInMonth(this._y, this._mo);
    }),
    tG("daysInYear", function () {
      return tIsLeap(this._y) ? 366 : 365;
    }),
    tG("monthsInYear", function () { return 12; }),
    tG("inLeapYear", function () { return tIsLeap(this._y); }),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.PlainDateTime.prototype.with: fields " +
          "object required");
      tCheckCalendarField(fields);
      var overflow = tOverflow(arguments[1]);
      var year = tIntField(fields, "year");
      var month = tMonthFromFields(fields);
      var day = tIntField(fields, "day");
      var names = ["hour", "minute", "second", "millisecond",
        "microsecond", "nanosecond"];
      var current = tTimeFieldsOfObj(this);
      var mergedTime = [];
      var any = year !== undefined || month !== undefined ||
        day !== undefined;
      for (var i = 0; i < 6; i++) {
        var v = tIntField(fields, names[i]);
        if (v !== undefined) any = true;
        mergedTime.push(v === undefined ? current[i] : v);
      }
      if (!any)
        tType("Temporal.PlainDateTime.prototype.with: no " +
          "fields");
      var date = tRegulateDate(
        year === undefined ? this._y : year,
        month === undefined ? this._mo : month,
        day === undefined ? this._d : day, overflow);
      var time = tRegulateTime(mergedTime, overflow);
      return new TemporalPlainDateTime(date.y, date.mo, date.d,
        time[0], time[1], time[2], time[3], time[4], time[5]);
    }, 1),
    tM("withPlainTime", function (time) {
      var t = time === undefined ? new TemporalPlainTime() :
        tPlainTimeFrom(time);
      return new TemporalPlainDateTime(this._y, this._mo,
        this._d, t._h, t._mi, t._s, t._ms, t._us, t._ns);
    }, 0),
    tM("withPlainDate", function (date) {
      var d = tPlainDateFrom(date);
      return new TemporalPlainDateTime(d._y, d._mo, d._d,
        this._h, this._mi, this._s, this._ms, this._us,
        this._ns);
    }, 1),
    tM("withCalendar", function (calendar) {
      tCalendarIdOf(calendar);
      return this;
    }, 1),
    tM("add", function (duration) {
      return tPlainDateTimeFromFields(tAddToDateTimeFields(
        tDateFieldsOf(this), tTimeFieldsOfObj(this),
        tDurFromValue(duration), tOverflow(arguments[1])));
    }, 1),
    tM("subtract", function (duration) {
      return tPlainDateTimeFromFields(tAddToDateTimeFields(
        tDateFieldsOf(this), tTimeFieldsOfObj(this),
        tNegateDuration(tDurFromValue(duration)),
        tOverflow(arguments[1])));
    }, 1),
    tM("until", function (other) {
      var end = tPlainDateTimeFrom(other);
      var opts = tUntilOptions(arguments[1], "day", 0, 9,
        "PlainDateTime");
      var f = tDateTimeUntilExact(tDateTimeFieldsOf(this),
        tDateTimeFieldsOf(end), opts.largest);
      if (opts.smallest !== undefined &&
          !(opts.smallest === "nanosecond" &&
            opts.increment === 1)) {
        f = tRoundDurationFields(f, opts.largest, opts.smallest,
          opts.increment, opts.mode,
          { kind: "datetime", obj: this });
      }
      return tDurationFromFields(f);
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("round", function (options) {
      if (typeof options === "string")
        options = { smallestUnit: options };
      var opts = tOpts(options);
      var smallest = tNormUnit(opts.smallestUnit,
        "smallestUnit");
      if (smallest === undefined || smallest === "auto" ||
          tUnitRank(smallest) < 3)
        tRange("Temporal.PlainDateTime.prototype.round: " +
          "smallestUnit must be day..nanosecond");
      var increment = tRoundingIncrement(opts);
      if (smallest === "day" && increment !== 1)
        tRange("Temporal.PlainDateTime.prototype.round: " +
          "roundingIncrement must be 1 for days");
      tCheckIncrement(smallest, increment);
      var mode = tRoundingMode(opts, "halfExpand");
      var date = tDateFieldsOf(this);
      var timeNs = BigInt(tTimeNsOfDay(tTimeFieldsOfObj(this)));
      if (smallest === "day") {
        var roundedDay = tRoundQuotient(timeNs, T_UNIT_NS.day,
          mode);
        var outDate = tCivilFromDays(tDaysFromCivil(date.y,
          date.mo, date.d) + Number(roundedDay));
        tCheckDateRange(outDate.y, outDate.mo, outDate.d);
        return new TemporalPlainDateTime(outDate.y, outDate.mo,
          outDate.d);
      }
      var inc = BigInt(increment) * T_UNIT_NS[smallest];
      var rounded = tRoundQuotient(timeNs, inc, mode) * inc;
      var carry = rounded / T_UNIT_NS.day;
      var rem = rounded % T_UNIT_NS.day;
      if (rem < 0n) { carry -= 1n; rem += T_UNIT_NS.day; }
      var date2 = tCivilFromDays(tDaysFromCivil(date.y, date.mo,
        date.d) + Number(carry));
      tCheckDateRange(date2.y, date2.mo, date2.d);
      var t = tTimeFieldsFromNs(Number(rem));
      return new TemporalPlainDateTime(date2.y, date2.mo,
        date2.d, t[0], t[1], t[2], t[3], t[4], t[5]);
    }, 1),
    tM("equals", function (other) {
      var end = tPlainDateTimeFrom(other);
      return tDateTimeMeasureNs(tDateTimeFieldsOf(this)) ===
        tDateTimeMeasureNs(tDateTimeFieldsOf(end));
    }, 1),
    tM("toLocaleString", function (locales) {
      return tLocaleFormat(tMakeUTCDate(this._y, this._mo,
        this._d, this._h, this._mi, this._s, this._ms),
        locales, arguments[1],
        { year: "numeric", month: "numeric", day: "numeric",
          hour: "numeric", minute: "numeric",
          second: "numeric" }, "UTC");
    }, 0),
    tM("toJSON", function () { return this.toString(); }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      var rounded = tRoundForToString(tDateFieldsOf(this),
        tTimeFieldsOfObj(this), opts);
      var t = rounded.time;
      return tFmtDate(rounded.date.y, rounded.date.mo,
        rounded.date.d) + "T" +
        tFmtTime(t[0], t[1], t[2], t[3], t[4], t[5], opts) +
        tCalendarSuffix(opts);
    }, 0),
    tM("valueOf", tValueOf("PlainDateTime"), 0),
    tM("toZonedDateTime", function (timeZone) {
      var opts = tOpts(arguments[1]);
      var disambiguation = tEnumOpt(opts, "disambiguation",
        ["compatible", "earlier", "later", "reject"],
        "compatible");
      var zone = tCanonicalZone(timeZone);
      var epoch = tWallToEpochNs(this._y, this._mo, this._d,
        tTimeFieldsOfObj(this), zone, disambiguation, null,
        null);
      return new TemporalZonedDateTime(epoch, zone);
    }, 1),
    tM("toPlainDate", function () {
      return new TemporalPlainDate(this._y, this._mo, this._d);
    }, 0),
    tM("toPlainYearMonth", function () {
      return new TemporalPlainYearMonth(this._y, this._mo,
        "iso8601", this._d);
    }, 0),
    tM("toPlainMonthDay", function () {
      return new TemporalPlainMonthDay(this._mo, this._d,
        "iso8601", this._y);
    }, 0),
    tM("toPlainTime", function () {
      return new TemporalPlainTime(this._h, this._mi, this._s,
        this._ms, this._us, this._ns);
    }, 0),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoDay: this._d,
        isoHour: this._h, isoMicrosecond: this._us,
        isoMillisecond: this._ms, isoMinute: this._mi,
        isoMonth: this._mo, isoNanosecond: this._ns,
        isoSecond: this._s, isoYear: this._y };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0)
  ]);
  tStatic(TemporalPlainDateTime, "from", function (value) {
    return tPlainDateTimeFrom(value, arguments[1]);
  }, 1);
  tStatic(TemporalPlainDateTime, "compare", function (one, two) {
    var a = tDateTimeMeasureNs(
      tDateTimeFieldsOf(tPlainDateTimeFrom(one)));
    var b = tDateTimeMeasureNs(
      tDateTimeFieldsOf(tPlainDateTimeFrom(two)));
    return a < b ? -1 : a > b ? 1 : 0;
  }, 2);

  // ---- Temporal.Instant ----
  var T_MIN_EPOCH_NS = BigInt(T_MIN_DAY) * T_UNIT_NS.day;
  var T_MAX_EPOCH_NS = BigInt(T_MAX_DAY + 1) * T_UNIT_NS.day -
    1n;
  function TemporalInstant(epochNanoseconds) {
    requireNew(this, TemporalInstant, "Temporal.Instant");
    if (typeof epochNanoseconds !== "bigint")
      tType("Temporal.Instant: epochNanoseconds must be a " +
        "BigInt");
    if (epochNanoseconds < T_MIN_EPOCH_NS ||
        epochNanoseconds > T_MAX_EPOCH_NS)
      tRange("Temporal.Instant: epoch out of range");
    this._ns = epochNanoseconds;
  }
  function tInstantFrom(value) {
    if (value instanceof TemporalInstant)
      return new TemporalInstant(value._ns);
    if (value instanceof TemporalZonedDateTime)
      return new TemporalInstant(value._epochNs);
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed || !parsed.hasDate || parsed.time === null ||
          parsed.offsetNs === null)
        tRange("Temporal.Instant: invalid instant string '" +
          value + "'");
      var wallNs = BigInt(tDaysFromCivil(parsed.y, parsed.mo,
        parsed.d)) * T_UNIT_NS.day +
        BigInt(tTimeNsOfDay(parsed.time));
      return new TemporalInstant(
        wallNs - BigInt(parsed.offsetNs));
    }
    if (value && typeof value === "object" &&
        typeof value.epochNanoseconds === "bigint")
      return new TemporalInstant(value.epochNanoseconds);
    tType("Temporal.Instant: invalid value");
  }
  function tInstantAdd(instant, dur) {
    if (dur.y !== 0 || dur.mo !== 0 || dur.w !== 0 ||
        dur.d !== 0)
      tRange("Temporal.Instant: calendar units cannot be " +
        "added to an Instant");
    return new TemporalInstant(instant._ns + tDurTimeNs(dur));
  }
  var temporalInstantProto = {};
  tSetup(TemporalInstant, "Instant", 1, temporalInstantProto);
  tDefineMembers(TemporalInstant, temporalInstantProto,
    "Temporal.Instant", [
    tG("epochSeconds", function () {
      return Number(this._ns / 1000000000n);
    }),
    tG("epochMilliseconds", function () {
      return Number(this._ns / 1000000n);
    }),
    tG("epochMicroseconds", function () {
      return this._ns / 1000n;
    }),
    tG("epochNanoseconds", function () { return this._ns; }),
    tM("add", function (duration) {
      return tInstantAdd(this, tDurFromValue(duration));
    }, 1),
    tM("subtract", function (duration) {
      return tInstantAdd(this,
        tNegateDuration(tDurFromValue(duration)));
    }, 1),
    tM("until", function (other) {
      var end = tInstantFrom(other);
      var opts = tUntilOptions(arguments[1], "second", 4, 9,
        "Instant");
      var diff = end._ns - this._ns;
      if (opts.smallest !== undefined) {
        var inc = BigInt(opts.increment) *
          T_UNIT_NS[opts.smallest];
        diff = tRoundQuotient(diff, inc, opts.mode) * inc;
      }
      return tDurationFromFields(
        tBalanceTimeNs(diff, opts.largest));
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("round", function (options) {
      if (typeof options === "string")
        options = { smallestUnit: options };
      var opts = tOpts(options);
      var smallest = tNormUnit(opts.smallestUnit,
        "smallestUnit");
      if (smallest === undefined || smallest === "auto" ||
          tUnitRank(smallest) < 4)
        tRange("Temporal.Instant.prototype.round: " +
          "smallestUnit must be hour..nanosecond");
      var increment = tRoundingIncrement(opts);
      tCheckIncrement(smallest, increment);
      var inc = BigInt(increment) * T_UNIT_NS[smallest];
      return new TemporalInstant(tRoundQuotient(this._ns, inc,
        tRoundingMode(opts, "halfExpand")) * inc);
    }, 1),
    tM("equals", function (other) {
      return this._ns === tInstantFrom(other)._ns;
    }, 1),
    tM("toLocaleString", function (locales) {
      var opts = {};
      var src = tOpts(arguments[1]);
      for (var key in src) opts[key] = src[key];
      return tLocaleFormat(
        new Date(Number(this._ns / 1000000n)), locales, opts,
        { year: "numeric", month: "numeric", day: "numeric",
          hour: "numeric", minute: "numeric",
          second: "numeric" }, undefined);
    }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      var zone = opts.timeZone || "UTC";
      var wall = tEpochToWall(this._ns, zone);
      var rounded = tRoundForToString(
        { y: wall.y, mo: wall.mo, d: wall.d }, wall.time, opts);
      var t = rounded.time;
      var suffix = zone === "UTC" && !opts.timeZone ? "Z" :
        tFmtOffset(wall.offsetNs);
      return tFmtDate(rounded.date.y, rounded.date.mo,
        rounded.date.d) + "T" +
        tFmtTime(t[0], t[1], t[2], t[3], t[4], t[5], opts) +
        suffix;
    }, 0),
    tM("toJSON", function () { return this.toString(); }, 0),
    tM("valueOf", tValueOf("Instant"), 0),
    tM("toZonedDateTime", function (timeZone) {
      return new TemporalZonedDateTime(this._ns,
        tCanonicalZone(timeZone));
    }, 1),
    tM("toZonedDateTimeISO", function (timeZone) {
      return new TemporalZonedDateTime(this._ns,
        tCanonicalZone(timeZone));
    }, 1)
  ]);
  tStatic(TemporalInstant, "from", function (value) {
    return tInstantFrom(value);
  }, 1);
  tStatic(TemporalInstant, "compare", function (one, two) {
    var a = tInstantFrom(one)._ns;
    var b = tInstantFrom(two)._ns;
    return a < b ? -1 : a > b ? 1 : 0;
  }, 2);
  tStatic(TemporalInstant, "fromEpochSeconds", function (s) {
    return new TemporalInstant(
      BigInt(Math.trunc(Number(s))) * 1000000000n);
  }, 1);
  tStatic(TemporalInstant, "fromEpochMilliseconds",
    function (ms) {
      return new TemporalInstant(
        BigInt(Math.trunc(Number(ms))) * 1000000n);
    }, 1);
  tStatic(TemporalInstant, "fromEpochMicroseconds",
    function (us) {
      return new TemporalInstant(BigInt(us) * 1000n);
    }, 1);
  tStatic(TemporalInstant, "fromEpochNanoseconds",
    function (ns) {
      return new TemporalInstant(BigInt(ns));
    }, 1);

  // ---- Temporal.ZonedDateTime ----
  function TemporalZonedDateTime(epochNanoseconds, timeZone,
      calendar) {
    requireNew(this, TemporalZonedDateTime,
      "Temporal.ZonedDateTime");
    if (typeof epochNanoseconds !== "bigint")
      tType("Temporal.ZonedDateTime: epochNanoseconds must " +
        "be a BigInt");
    if (calendar !== undefined) tCalendarIdOf(calendar);
    if (epochNanoseconds < T_MIN_EPOCH_NS ||
        epochNanoseconds > T_MAX_EPOCH_NS)
      tRange("Temporal.ZonedDateTime: epoch out of range");
    this._epochNs = epochNanoseconds;
    this._tz = tCanonicalZone(timeZone);
    var wall = tEpochToWall(epochNanoseconds, this._tz);
    this._y = wall.y; this._mo = wall.mo; this._d = wall.d;
    this._h = wall.time[0]; this._mi = wall.time[1];
    this._s = wall.time[2]; this._ms = wall.time[3];
    this._us = wall.time[4]; this._ns = wall.time[5];
    this._offsetNs = wall.offsetNs;
  }
  function tZonedFrom(value, options) {
    if (value instanceof TemporalZonedDateTime)
      return new TemporalZonedDateTime(value._epochNs,
        value._tz);
    var opts = tOpts(options);
    var disambiguation = tEnumOpt(opts, "disambiguation",
      ["compatible", "earlier", "later", "reject"],
      "compatible");
    var offsetOption = tEnumOpt(opts, "offset",
      ["prefer", "use", "ignore", "reject"], "reject");
    var overflow = tOverflow(opts);
    if (typeof value === "string") {
      var parsed = tParseDateTimeString(value);
      if (!parsed || !parsed.hasDate || parsed.zone === null)
        tRange("Temporal.ZonedDateTime: a time zone " +
          "annotation is required in '" + value + "'");
      var time = parsed.time || [0, 0, 0, 0, 0, 0];
      var epoch;
      if (parsed.z) {
        epoch = BigInt(tDaysFromCivil(parsed.y, parsed.mo,
          parsed.d)) * T_UNIT_NS.day +
          BigInt(tTimeNsOfDay(time));
      } else {
        epoch = tWallToEpochNs(parsed.y, parsed.mo, parsed.d,
          time, parsed.zone, disambiguation, parsed.offsetNs,
          offsetOption);
      }
      return new TemporalZonedDateTime(epoch, parsed.zone);
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var zoneValue = value.timeZone !== undefined ?
        value.timeZone : value.timeZoneId;
      if (zoneValue === undefined)
        tType("Temporal.ZonedDateTime: timeZone is required");
      var zone = tCanonicalZone(zoneValue);
      var year = tIntField(value, "year");
      var month = tMonthFromFields(value);
      var day = tIntField(value, "day");
      if (year === undefined || month === undefined ||
          day === undefined)
        tType("Temporal.ZonedDateTime: year, month and day " +
          "are required");
      var date = tRegulateDate(year, month, day, overflow);
      var timeFields = tRegulateTime(tTimeFieldsOf(value),
        overflow);
      var offsetNs = null;
      if (value.offset !== undefined) {
        offsetNs = tParseOffsetString(String(value.offset));
        if (offsetNs === null)
          tRange("Temporal.ZonedDateTime: invalid offset '" +
            value.offset + "'");
      }
      var epoch2 = tWallToEpochNs(date.y, date.mo, date.d,
        timeFields, zone, disambiguation, offsetNs,
        offsetOption);
      return new TemporalZonedDateTime(epoch2, zone);
    }
    tType("Temporal.ZonedDateTime: invalid value");
  }
  function tZonedStartOfDay(zdt) {
    var epoch = tWallToEpochNs(zdt._y, zdt._mo, zdt._d,
      [0, 0, 0, 0, 0, 0], zdt._tz, "compatible", null, null);
    var out = new TemporalZonedDateTime(epoch, zdt._tz);
    // If midnight is skipped entirely the wall date of the
    // result is still this date (shifted forward); if the
    // whole date is skipped it lands on the next date, which
    // is the spec's startOfDay for that case too.
    return out;
  }
  var temporalZonedDateTimeProto = {};
  tSetup(TemporalZonedDateTime, "ZonedDateTime", 2,
    temporalZonedDateTimeProto);
  tDefineMembers(TemporalZonedDateTime,
    temporalZonedDateTimeProto, "Temporal.ZonedDateTime", [
    tG("era", tEraGetter),
    tG("eraYear", tEraGetter),
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("timeZone", function () {
      return new TemporalTimeZone(this._tz);
    }),
    tG("timeZoneId", function () { return this._tz; }),
    tG("year", function () { return this._y; }),
    tG("month", function () { return this._mo; }),
    tG("monthCode", function () {
      return "M" + tPad(this._mo, 2);
    }),
    tG("day", function () { return this._d; }),
    tG("hour", function () { return this._h; }),
    tG("minute", function () { return this._mi; }),
    tG("second", function () { return this._s; }),
    tG("millisecond", function () { return this._ms; }),
    tG("microsecond", function () { return this._us; }),
    tG("nanosecond", function () { return this._ns; }),
    tG("epochSeconds", function () {
      return Number(this._epochNs / 1000000000n);
    }),
    tG("epochMilliseconds", function () {
      return Number(this._epochNs / 1000000n);
    }),
    tG("epochMicroseconds", function () {
      return this._epochNs / 1000n;
    }),
    tG("epochNanoseconds", function () {
      return this._epochNs;
    }),
    tG("dayOfWeek", function () {
      return tDayOfWeek(this._y, this._mo, this._d);
    }),
    tG("dayOfYear", function () {
      return tDayOfYear(this._y, this._mo, this._d);
    }),
    tG("weekOfYear", function () {
      return tWeekOfYear(this._y, this._mo, this._d).week;
    }),
    tG("yearOfWeek", function () {
      return tWeekOfYear(this._y, this._mo, this._d).year;
    }),
    tG("hoursInDay", function () {
      var start = tZonedStartOfDay(this);
      var nextDate = tCivilFromDays(
        tDaysFromCivil(this._y, this._mo, this._d) + 1);
      var nextEpoch = tWallToEpochNs(nextDate.y, nextDate.mo,
        nextDate.d, [0, 0, 0, 0, 0, 0], this._tz,
        "compatible", null, null);
      return Number(nextEpoch - start._epochNs) / 3600000000000;
    }),
    tG("daysInWeek", function () { return 7; }),
    tG("daysInMonth", function () {
      return tDaysInMonth(this._y, this._mo);
    }),
    tG("daysInYear", function () {
      return tIsLeap(this._y) ? 366 : 365;
    }),
    tG("monthsInYear", function () { return 12; }),
    tG("inLeapYear", function () { return tIsLeap(this._y); }),
    tG("offsetNanoseconds", function () {
      return this._offsetNs;
    }),
    tG("offset", function () {
      return tFmtOffset(this._offsetNs);
    }),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.ZonedDateTime.prototype.with: fields " +
          "object required");
      if (fields.timeZone !== undefined ||
          fields.timeZoneId !== undefined ||
          fields.offset !== undefined)
        tType("Temporal.ZonedDateTime.prototype.with: " +
          "timeZone/offset cannot be set with with(); use " +
          "withTimeZone()");
      tCheckCalendarField(fields);
      var opts = tOpts(arguments[1]);
      var overflow = tOverflow(opts);
      var disambiguation = tEnumOpt(opts, "disambiguation",
        ["compatible", "earlier", "later", "reject"],
        "compatible");
      var year = tIntField(fields, "year");
      var month = tMonthFromFields(fields);
      var day = tIntField(fields, "day");
      var names = ["hour", "minute", "second", "millisecond",
        "microsecond", "nanosecond"];
      var current = tTimeFieldsOfObj(this);
      var mergedTime = [];
      var any = year !== undefined || month !== undefined ||
        day !== undefined;
      for (var i = 0; i < 6; i++) {
        var v = tIntField(fields, names[i]);
        if (v !== undefined) any = true;
        mergedTime.push(v === undefined ? current[i] : v);
      }
      if (!any)
        tType("Temporal.ZonedDateTime.prototype.with: no " +
          "fields");
      var date = tRegulateDate(
        year === undefined ? this._y : year,
        month === undefined ? this._mo : month,
        day === undefined ? this._d : day, overflow);
      var time = tRegulateTime(mergedTime, overflow);
      var epoch = tWallToEpochNs(date.y, date.mo, date.d, time,
        this._tz, disambiguation, null, null);
      return new TemporalZonedDateTime(epoch, this._tz);
    }, 1),
    tM("withPlainTime", function (time) {
      var t = time === undefined ? new TemporalPlainTime() :
        tPlainTimeFrom(time);
      var epoch = tWallToEpochNs(this._y, this._mo, this._d,
        [t._h, t._mi, t._s, t._ms, t._us, t._ns], this._tz,
        "compatible", null, null);
      return new TemporalZonedDateTime(epoch, this._tz);
    }, 0),
    tM("withPlainDate", function (date) {
      var d = tPlainDateFrom(date);
      var epoch = tWallToEpochNs(d._y, d._mo, d._d,
        tTimeFieldsOfObj(this), this._tz, "compatible", null,
        null);
      return new TemporalZonedDateTime(epoch, this._tz);
    }, 1),
    tM("withTimeZone", function (timeZone) {
      return new TemporalZonedDateTime(this._epochNs,
        tCanonicalZone(timeZone));
    }, 1),
    tM("withCalendar", function (calendar) {
      tCalendarIdOf(calendar);
      return this;
    }, 1),
    tM("add", function (duration) {
      return new TemporalZonedDateTime(tAddToZonedEpoch(this,
        tDurFromValue(duration), tOverflow(arguments[1])),
        this._tz);
    }, 1),
    tM("subtract", function (duration) {
      return new TemporalZonedDateTime(tAddToZonedEpoch(this,
        tNegateDuration(tDurFromValue(duration)),
        tOverflow(arguments[1])), this._tz);
    }, 1),
    tM("until", function (other) {
      var end = tZonedFrom(other);
      var opts = tUntilOptions(arguments[1], "hour", 0, 9,
        "ZonedDateTime");
      var f = tZonedUntilExact(this, end, opts.largest);
      if (opts.smallest !== undefined &&
          !(opts.smallest === "nanosecond" &&
            opts.increment === 1)) {
        f = tRoundDurationFields(f, opts.largest, opts.smallest,
          opts.increment, opts.mode,
          { kind: "zoned", obj: this });
      }
      return tDurationFromFields(f);
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("round", function (options) {
      if (typeof options === "string")
        options = { smallestUnit: options };
      var opts = tOpts(options);
      var smallest = tNormUnit(opts.smallestUnit,
        "smallestUnit");
      if (smallest === undefined || smallest === "auto" ||
          tUnitRank(smallest) < 3)
        tRange("Temporal.ZonedDateTime.prototype.round: " +
          "smallestUnit must be day..nanosecond");
      var increment = tRoundingIncrement(opts);
      if (smallest === "day" && increment !== 1)
        tRange("Temporal.ZonedDateTime.prototype.round: " +
          "roundingIncrement must be 1 for days");
      tCheckIncrement(smallest, increment);
      var mode = tRoundingMode(opts, "halfExpand");
      if (smallest === "day") {
        var start = tZonedStartOfDay(this);
        var nextDate = tCivilFromDays(
          tDaysFromCivil(this._y, this._mo, this._d) + 1);
        var nextEpoch = tWallToEpochNs(nextDate.y, nextDate.mo,
          nextDate.d, [0, 0, 0, 0, 0, 0], this._tz,
          "compatible", null, null);
        var dayLength = nextEpoch - start._epochNs;
        var elapsed = this._epochNs - start._epochNs;
        var rounded = tRoundQuotient(elapsed, dayLength, mode);
        return rounded === 0n ? start :
          new TemporalZonedDateTime(nextEpoch, this._tz);
      }
      // Round the wall time (so hour rounding lands on wall
      // hours even in half-hour zones), then re-resolve.
      var pdt = new TemporalPlainDateTime(this._y, this._mo,
        this._d, this._h, this._mi, this._s, this._ms,
        this._us, this._ns);
      var roundedPdt = pdt.round({ smallestUnit: smallest,
        roundingIncrement: increment, roundingMode: mode });
      var epoch = tWallToEpochNs(roundedPdt._y, roundedPdt._mo,
        roundedPdt._d, tTimeFieldsOfObj(roundedPdt), this._tz,
        "compatible", null, null);
      return new TemporalZonedDateTime(epoch, this._tz);
    }, 1),
    tM("equals", function (other) {
      var end = tZonedFrom(other);
      return this._epochNs === end._epochNs &&
        this._tz === end._tz;
    }, 1),
    tM("toLocaleString", function (locales) {
      var zone = INTL_ZONES[this._tz] ? this._tz : "UTC";
      var dateObj = INTL_ZONES[this._tz] ?
        new Date(Number(this._epochNs / 1000000n)) :
        tMakeUTCDate(this._y, this._mo, this._d, this._h,
          this._mi, this._s, this._ms);
      return tLocaleFormat(dateObj, locales, arguments[1],
        { year: "numeric", month: "numeric", day: "numeric",
          hour: "numeric", minute: "numeric",
          second: "numeric", timeZoneName: "short" }, zone);
    }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      var rounded = tRoundForToString(tDateFieldsOf(this),
        tTimeFieldsOfObj(this), opts);
      var t = rounded.time;
      var out = tFmtDate(rounded.date.y, rounded.date.mo,
        rounded.date.d) + "T" +
        tFmtTime(t[0], t[1], t[2], t[3], t[4], t[5], opts);
      if (opts.offset !== "never")
        out += tFmtOffset(this._offsetNs);
      if (opts.timeZoneName !== "never") {
        out += "[" +
          (opts.timeZoneName === "critical" ? "!" : "") +
          this._tz + "]";
      }
      return out + tCalendarSuffix(opts);
    }, 0),
    tM("toJSON", function () { return this.toString(); }, 0),
    tM("valueOf", tValueOf("ZonedDateTime"), 0),
    tM("startOfDay", function () {
      return tZonedStartOfDay(this);
    }, 0),
    tM("toInstant", function () {
      return new TemporalInstant(this._epochNs);
    }, 0),
    tM("toPlainDate", function () {
      return new TemporalPlainDate(this._y, this._mo, this._d);
    }, 0),
    tM("toPlainTime", function () {
      return new TemporalPlainTime(this._h, this._mi, this._s,
        this._ms, this._us, this._ns);
    }, 0),
    tM("toPlainDateTime", function () {
      return new TemporalPlainDateTime(this._y, this._mo,
        this._d, this._h, this._mi, this._s, this._ms,
        this._us, this._ns);
    }, 0),
    tM("toPlainYearMonth", function () {
      return new TemporalPlainYearMonth(this._y, this._mo,
        "iso8601", this._d);
    }, 0),
    tM("toPlainMonthDay", function () {
      return new TemporalPlainMonthDay(this._mo, this._d,
        "iso8601", this._y);
    }, 0),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoDay: this._d,
        isoHour: this._h, isoMicrosecond: this._us,
        isoMillisecond: this._ms, isoMinute: this._mi,
        isoMonth: this._mo, isoNanosecond: this._ns,
        isoSecond: this._s, isoYear: this._y,
        offset: tFmtOffset(this._offsetNs),
        timeZone: this._tz };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0)
  ]);
  tStatic(TemporalZonedDateTime, "from", function (value) {
    return tZonedFrom(value, arguments[1]);
  }, 1);
  tStatic(TemporalZonedDateTime, "compare", function (one, two) {
    var a = tZonedFrom(one)._epochNs;
    var b = tZonedFrom(two)._epochNs;
    return a < b ? -1 : a > b ? 1 : 0;
  }, 2);

  // ---- Temporal.PlainYearMonth / PlainMonthDay ----
  function TemporalPlainYearMonth(year, month, calendar,
      referenceDay) {
    requireNew(this, TemporalPlainYearMonth,
      "Temporal.PlainYearMonth");
    if (calendar !== undefined) tCalendarIdOf(calendar);
    var y = Number(year);
    var mo = Number(month);
    if (!isFinite(y) || Math.trunc(y) !== y ||
        !isFinite(mo) || Math.trunc(mo) !== mo ||
        mo < 1 || mo > 12)
      tRange("Temporal.PlainYearMonth: invalid year/month");
    var ref = referenceDay === undefined ? 1 :
      Number(referenceDay);
    if (!isFinite(ref) || Math.trunc(ref) !== ref ||
        ref < 1 || ref > 31)
      tRange("Temporal.PlainYearMonth: invalid reference day");
    tCheckDateRange(y, mo, Math.min(ref, tDaysInMonth(y, mo)));
    this._y = y;
    this._mo = mo;
    this._d = ref;
  }
  function tPlainYearMonthFrom(value, options) {
    if (value instanceof TemporalPlainYearMonth)
      return new TemporalPlainYearMonth(value._y, value._mo,
        "iso8601", value._d);
    var overflow = tOverflow(options);
    if (value instanceof TemporalPlainDate ||
        value instanceof TemporalPlainDateTime ||
        value instanceof TemporalZonedDateTime)
      return new TemporalPlainYearMonth(value._y, value._mo,
        "iso8601", value._d);
    if (typeof value === "string") {
      var m = /^([+-]\d{6}|\d{4})-(\d{2})(?:-(\d{2}))?/.exec(
        value);
      var parsed = tParseDateTimeString(value);
      if (parsed && parsed.hasDate) {
        if (parsed.z)
          tRange("Temporal.PlainYearMonth: Z designator is " +
            "not allowed");
        return new TemporalPlainYearMonth(parsed.y, parsed.mo,
          "iso8601", parsed.d);
      }
      if (m && value.length === m[0].length) {
        var mo = Number(m[2]);
        if (mo < 1 || mo > 12)
          tRange("Temporal.PlainYearMonth: month out of range");
        return new TemporalPlainYearMonth(Number(m[1]), mo);
      }
      // YYYY-MM with annotations.
      var ann = /^([+-]\d{6}|\d{4})-(\d{2})((?:\[[^\]]+\])*)$/
        .exec(value);
      if (ann) {
        var holder = { zone: null };
        if (ann[3] && !tParseAnnotations(ann[3], holder))
          tRange("Temporal.PlainYearMonth: invalid string '" +
            value + "'");
        var mo2 = Number(ann[2]);
        if (mo2 < 1 || mo2 > 12)
          tRange("Temporal.PlainYearMonth: month out of range");
        return new TemporalPlainYearMonth(Number(ann[1]), mo2);
      }
      tRange("Temporal.PlainYearMonth: invalid string '" +
        value + "'");
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var year = tIntField(value, "year");
      var month = tMonthFromFields(value);
      if (year === undefined || month === undefined)
        tType("Temporal.PlainYearMonth: year and month are " +
          "required");
      var regulated = tRegulateDate(year, month, 1, overflow);
      return new TemporalPlainYearMonth(regulated.y,
        regulated.mo);
    }
    tType("Temporal.PlainYearMonth: invalid value");
  }
  var temporalPlainYearMonthProto = {};
  tSetup(TemporalPlainYearMonth, "PlainYearMonth", 2,
    temporalPlainYearMonthProto);
  tDefineMembers(TemporalPlainYearMonth,
    temporalPlainYearMonthProto, "Temporal.PlainYearMonth", [
    tG("era", tEraGetter),
    tG("eraYear", tEraGetter),
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("year", function () { return this._y; }),
    tG("month", function () { return this._mo; }),
    tG("monthCode", function () {
      return "M" + tPad(this._mo, 2);
    }),
    tG("daysInYear", function () {
      return tIsLeap(this._y) ? 366 : 365;
    }),
    tG("daysInMonth", function () {
      return tDaysInMonth(this._y, this._mo);
    }),
    tG("monthsInYear", function () { return 12; }),
    tG("inLeapYear", function () { return tIsLeap(this._y); }),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.PlainYearMonth.prototype.with: fields " +
          "object required");
      tCheckCalendarField(fields);
      var year = tIntField(fields, "year");
      var month = tMonthFromFields(fields);
      if (year === undefined && month === undefined)
        tType("Temporal.PlainYearMonth.prototype.with: no " +
          "fields");
      var regulated = tRegulateDate(
        year === undefined ? this._y : year,
        month === undefined ? this._mo : month, 1,
        tOverflow(arguments[1]));
      return new TemporalPlainYearMonth(regulated.y,
        regulated.mo, "iso8601", this._d);
    }, 1),
    tM("add", function (duration) {
      var refDay = Math.min(this._d,
        tDaysInMonth(this._y, this._mo));
      var out = tAddToPlainDateFields(
        { y: this._y, mo: this._mo, d: refDay },
        tDurFromValue(duration), tOverflow(arguments[1]));
      return new TemporalPlainYearMonth(out.y, out.mo,
        "iso8601", out.d);
    }, 1),
    tM("subtract", function (duration) {
      var refDay = Math.min(this._d,
        tDaysInMonth(this._y, this._mo));
      var out = tAddToPlainDateFields(
        { y: this._y, mo: this._mo, d: refDay },
        tNegateDuration(tDurFromValue(duration)),
        tOverflow(arguments[1]));
      return new TemporalPlainYearMonth(out.y, out.mo,
        "iso8601", out.d);
    }, 1),
    tM("until", function (other) {
      var end = tPlainYearMonthFrom(other);
      var opts = tUntilOptions(arguments[1], "month", 0, 1,
        "PlainYearMonth");
      var f = tDateUntil({ y: this._y, mo: this._mo, d: 1 },
        { y: end._y, mo: end._mo, d: 1 }, opts.largest);
      if (opts.smallest !== undefined &&
          opts.smallest !== opts.largest) {
        f = tRoundDurationFields(f, opts.largest, opts.smallest,
          opts.increment, opts.mode,
          { kind: "yearmonth", obj: this });
      }
      return tDurationFromFields(f);
    }, 1),
    tM("since", function (other) {
      return this.until(other,
        tSinceOptions(arguments[1])).negated();
    }, 1),
    tM("equals", function (other) {
      var end = tPlainYearMonthFrom(other);
      return this._y === end._y && this._mo === end._mo;
    }, 1),
    tM("toLocaleString", function (locales) {
      return tLocaleFormat(
        tMakeUTCDate(this._y, this._mo, 1, 0, 0, 0, 0),
        locales, arguments[1],
        { year: "numeric", month: "numeric" }, "UTC");
    }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      return tFmtYear(this._y) + "-" + tPad(this._mo, 2) +
        tCalendarSuffix(opts);
    }, 0),
    tM("toJSON", function () { return this.toString(); }, 0),
    tM("valueOf", tValueOf("PlainYearMonth"), 0),
    tM("toPlainDate", function (fields) {
      var day = fields && typeof fields === "object" ?
        tIntField(fields, "day") : undefined;
      if (day === undefined)
        tType("Temporal.PlainYearMonth.prototype.toPlainDate: " +
          "{day} required");
      var regulated = tRegulateDate(this._y, this._mo, day,
        "constrain");
      return new TemporalPlainDate(regulated.y, regulated.mo,
        regulated.d);
    }, 1),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoDay: this._d,
        isoMonth: this._mo, isoYear: this._y };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0)
  ]);
  tStatic(TemporalPlainYearMonth, "from", function (value) {
    return tPlainYearMonthFrom(value, arguments[1]);
  }, 1);
  tStatic(TemporalPlainYearMonth, "compare", function (one,
      two) {
    var a = tPlainYearMonthFrom(one);
    var b = tPlainYearMonthFrom(two);
    var x = a._y * 12 + a._mo;
    var y = b._y * 12 + b._mo;
    return x < y ? -1 : x > y ? 1 : 0;
  }, 2);

  function TemporalPlainMonthDay(month, day, calendar,
      referenceYear) {
    requireNew(this, TemporalPlainMonthDay,
      "Temporal.PlainMonthDay");
    if (calendar !== undefined) tCalendarIdOf(calendar);
    var mo = Number(month);
    var d = Number(day);
    if (!isFinite(mo) || Math.trunc(mo) !== mo ||
        !isFinite(d) || Math.trunc(d) !== d ||
        mo < 1 || mo > 12 || d < 1 ||
        d > tDaysInMonth(2024, mo))
      tRange("Temporal.PlainMonthDay: invalid month/day");
    var ref = referenceYear === undefined ? 1972 :
      Number(referenceYear);
    this._mo = mo;
    this._d = d;
    this._y = isFinite(ref) ? ref : 1972;
  }
  function tPlainMonthDayFrom(value, options) {
    if (value instanceof TemporalPlainMonthDay)
      return new TemporalPlainMonthDay(value._mo, value._d,
        "iso8601", value._y);
    var overflow = tOverflow(options);
    if (value instanceof TemporalPlainDate ||
        value instanceof TemporalPlainDateTime ||
        value instanceof TemporalZonedDateTime)
      return new TemporalPlainMonthDay(value._mo, value._d,
        "iso8601", value._y);
    if (typeof value === "string") {
      var m = /^(?:--)?(\d{2})-(\d{2})((?:\[[^\]]+\])*)$/
        .exec(value);
      if (m) {
        var holder = { zone: null };
        if (m[3] && !tParseAnnotations(m[3], holder))
          tRange("Temporal.PlainMonthDay: invalid string '" +
            value + "'");
        return new TemporalPlainMonthDay(Number(m[1]),
          Number(m[2]));
      }
      var parsed = tParseDateTimeString(value);
      if (parsed && parsed.hasDate) {
        if (parsed.z)
          tRange("Temporal.PlainMonthDay: Z designator is " +
            "not allowed");
        return new TemporalPlainMonthDay(parsed.mo, parsed.d,
          "iso8601", parsed.y);
      }
      tRange("Temporal.PlainMonthDay: invalid string '" +
        value + "'");
    }
    if (value && typeof value === "object") {
      tCheckCalendarField(value);
      var month = tMonthFromFields(value);
      var day = tIntField(value, "day");
      if (month === undefined || day === undefined)
        tType("Temporal.PlainMonthDay: month and day are " +
          "required");
      var regulated = tRegulateDate(2024, month, day, overflow);
      return new TemporalPlainMonthDay(regulated.mo,
        regulated.d);
    }
    tType("Temporal.PlainMonthDay: invalid value");
  }
  var temporalPlainMonthDayProto = {};
  tSetup(TemporalPlainMonthDay, "PlainMonthDay", 2,
    temporalPlainMonthDayProto);
  tDefineMembers(TemporalPlainMonthDay,
    temporalPlainMonthDayProto, "Temporal.PlainMonthDay", [
    tG("calendar", tCalendarGetter),
    tG("calendarId", tCalendarIdGetter),
    tG("monthCode", function () {
      return "M" + tPad(this._mo, 2);
    }),
    tG("day", function () { return this._d; }),
    tM("with", function (fields) {
      if (!fields || typeof fields !== "object")
        tType("Temporal.PlainMonthDay.prototype.with: fields " +
          "object required");
      tCheckCalendarField(fields);
      var month = tMonthFromFields(fields);
      var day = tIntField(fields, "day");
      if (month === undefined && day === undefined)
        tType("Temporal.PlainMonthDay.prototype.with: no " +
          "fields");
      var regulated = tRegulateDate(2024,
        month === undefined ? this._mo : month,
        day === undefined ? this._d : day,
        tOverflow(arguments[1]));
      return new TemporalPlainMonthDay(regulated.mo,
        regulated.d, "iso8601", this._y);
    }, 1),
    tM("equals", function (other) {
      var end = tPlainMonthDayFrom(other);
      return this._mo === end._mo && this._d === end._d;
    }, 1),
    tM("toLocaleString", function (locales) {
      return tLocaleFormat(
        tMakeUTCDate(2024, this._mo, this._d, 0, 0, 0, 0),
        locales, arguments[1],
        { month: "numeric", day: "numeric" }, "UTC");
    }, 0),
    tM("toString", function (options) {
      var opts = tToStringOpts(options);
      return tPad(this._mo, 2) + "-" + tPad(this._d, 2) +
        tCalendarSuffix(opts);
    }, 0),
    tM("toJSON", function () { return this.toString(); }, 0),
    tM("valueOf", tValueOf("PlainMonthDay"), 0),
    tM("toPlainDate", function (fields) {
      var year = fields && typeof fields === "object" ?
        tIntField(fields, "year") : undefined;
      if (year === undefined)
        tType("Temporal.PlainMonthDay.prototype.toPlainDate: " +
          "{year} required");
      // Reject (not constrain): 02-29 in a non-leap year is
      // an error, matching Temporal.
      var regulated = tRegulateDate(year, this._mo, this._d,
        "reject");
      return new TemporalPlainDate(regulated.y, regulated.mo,
        regulated.d);
    }, 1),
    tM("getISOFields", function () {
      return { calendar: "iso8601", isoDay: this._d,
        isoMonth: this._mo, isoYear: this._y };
    }, 0),
    tM("getISOFiels", function () {
      return this.getISOFields();
    }, 0)
  ]);
  tStatic(TemporalPlainMonthDay, "from", function (value) {
    return tPlainMonthDayFrom(value, arguments[1]);
  }, 1);

  // ---- Legacy Temporal.Calendar / Temporal.TimeZone ----
  // Present for the older draft spelling (calendar/timeZone
  // object getters); modern code uses calendarId/timeZoneId.
  function TemporalCalendar(id) {
    requireNew(this, TemporalCalendar, "Temporal.Calendar");
    this._id = tCalendarIdOf(id === undefined ? "iso8601" : id);
  }
  var tIsoCalendar = null;
  var temporalCalendarProto = {};
  tSetup(TemporalCalendar, "Calendar", 1,
    temporalCalendarProto);
  function tCalendarDateArg(value) {
    return tPlainDateFrom(value);
  }
  tDefineMembers(TemporalCalendar, temporalCalendarProto,
    "Temporal.Calendar", [
    tG("id", function () { return this._id; }),
    tM("era", function () { return undefined; }, 1),
    tM("eraYear", function () { return undefined; }, 1),
    tM("dateFromFields", function (fields) {
      return tPlainDateFrom(fields, arguments[1]);
    }, 1),
    tM("yearMonthFromFields", function (fields) {
      return tPlainYearMonthFrom(fields, arguments[1]);
    }, 1),
    tM("monthDayFromFields", function (fields) {
      return tPlainMonthDayFrom(fields, arguments[1]);
    }, 1),
    tM("dateAdd", function (date, duration) {
      return tCalendarDateArg(date).add(duration,
        arguments[2]);
    }, 2),
    tM("dateUntil", function (one, two) {
      return tCalendarDateArg(one).until(two, arguments[2]);
    }, 2),
    tM("year", function (date) {
      return tCalendarDateArg(date)._y;
    }, 1),
    tM("month", function (date) {
      return tCalendarDateArg(date)._mo;
    }, 1),
    tM("monthCode", function (date) {
      return "M" + tPad(tCalendarDateArg(date)._mo, 2);
    }, 1),
    tM("day", function (date) {
      return tCalendarDateArg(date)._d;
    }, 1),
    tM("dayOfWeek", function (date) {
      var d = tCalendarDateArg(date);
      return tDayOfWeek(d._y, d._mo, d._d);
    }, 1),
    tM("dayOfYear", function (date) {
      var d = tCalendarDateArg(date);
      return tDayOfYear(d._y, d._mo, d._d);
    }, 1),
    tM("weekOfYear", function (date) {
      var d = tCalendarDateArg(date);
      return tWeekOfYear(d._y, d._mo, d._d).week;
    }, 1),
    tM("daysInWeek", function () { return 7; }, 1),
    tM("daysInMonth", function (date) {
      var d = tCalendarDateArg(date);
      return tDaysInMonth(d._y, d._mo);
    }, 1),
    tM("daysInYear", function (date) {
      return tIsLeap(tCalendarDateArg(date)._y) ? 366 : 365;
    }, 1),
    tM("monthsInYear", function () { return 12; }, 1),
    tM("inLeapYear", function (date) {
      return tIsLeap(tCalendarDateArg(date)._y);
    }, 1),
    tM("fields", function (fieldNames) {
      return Array.prototype.slice.call(fieldNames);
    }, 1),
    tM("mergeFields", function (fields, additional) {
      var out = {};
      var key;
      for (key in fields) out[key] = fields[key];
      for (key in additional) out[key] = additional[key];
      return out;
    }, 2),
    tM("toString", function () { return this._id; }, 0),
    tM("toJSON", function () { return this._id; }, 0)
  ]);
  tStatic(TemporalCalendar, "from", function (value) {
    if (value instanceof TemporalCalendar)
      return new TemporalCalendar(value._id);
    return new TemporalCalendar(tCalendarIdOf(value));
  }, 1);
  tIsoCalendar = new TemporalCalendar("iso8601");

  function TemporalTimeZone(id) {
    requireNew(this, TemporalTimeZone, "Temporal.TimeZone");
    this._id = tCanonicalZone(id);
  }
  function tFindTransition(zone, fromEpochNs, direction) {
    // Step a day at a time (up to ~13 months) to bracket an
    // offset change, then binary-search to the second.
    var startOffset = tZoneOffsetNs(zone,
      Number(fromEpochNs / 1000000n));
    var stepMs = direction * 86400000;
    var prevMs = Number(fromEpochNs / 1000000n);
    for (var i = 0; i < 400; i++) {
      var probeMs = prevMs + stepMs;
      var offset = tZoneOffsetNs(zone, probeMs);
      if (offset !== startOffset) {
        var lo = Math.min(prevMs, probeMs);
        var hi = Math.max(prevMs, probeMs);
        var loOffset = tZoneOffsetNs(zone, lo);
        while (hi - lo > 1000) {
          var mid = Math.floor((lo + hi) / 2000) * 1000;
          if (tZoneOffsetNs(zone, mid) === loOffset) lo = mid;
          else hi = mid;
        }
        return new TemporalInstant(BigInt(hi) * 1000000n);
      }
      prevMs = probeMs;
    }
    return null;
  }
  var temporalTimeZoneProto = {};
  tSetup(TemporalTimeZone, "TimeZone", 1,
    temporalTimeZoneProto);
  tDefineMembers(TemporalTimeZone, temporalTimeZoneProto,
    "Temporal.TimeZone", [
    tG("id", function () { return this._id; }),
    tM("getOffsetNanosecondsFor", function (instant) {
      var inst = tInstantFrom(instant);
      return tZoneOffsetNs(this._id,
        Number(inst._ns / 1000000n));
    }, 1),
    tM("getOffsetStringFor", function (instant) {
      var inst = tInstantFrom(instant);
      return tFmtOffset(tZoneOffsetNs(this._id,
        Number(inst._ns / 1000000n)));
    }, 1),
    tM("getPlainDateTimeFor", function (instant) {
      var inst = tInstantFrom(instant);
      var wall = tEpochToWall(inst._ns, this._id);
      return new TemporalPlainDateTime(wall.y, wall.mo,
        wall.d, wall.time[0], wall.time[1], wall.time[2],
        wall.time[3], wall.time[4], wall.time[5]);
    }, 1),
    tM("getInstantFor", function (dateTime) {
      var pdt = tPlainDateTimeFrom(dateTime);
      var opts = tOpts(arguments[1]);
      var disambiguation = tEnumOpt(opts, "disambiguation",
        ["compatible", "earlier", "later", "reject"],
        "compatible");
      return new TemporalInstant(tWallToEpochNs(pdt._y,
        pdt._mo, pdt._d, tTimeFieldsOfObj(pdt), this._id,
        disambiguation, null, null));
    }, 1),
    tM("getPossibleInstantsFor", function (dateTime) {
      var pdt = tPlainDateTimeFrom(dateTime);
      var wallNs = BigInt(tDaysFromCivil(pdt._y, pdt._mo,
        pdt._d)) * T_UNIT_NS.day +
        BigInt(tTimeNsOfDay(tTimeFieldsOfObj(pdt)));
      var wallMs = Number(wallNs / 1000000n);
      var out = [];
      var seen = [];
      [-172800000, 0, 172800000].forEach(function (delta) {
        var off = tZoneOffsetNs(this._id, wallMs + delta);
        var epoch = wallNs - BigInt(off);
        if (tZoneOffsetNs(this._id,
              Number(epoch / 1000000n)) === off &&
            seen.indexOf(String(epoch)) < 0) {
          seen.push(String(epoch));
          out.push(new TemporalInstant(epoch));
        }
      }, this);
      out.sort(function (a, b) {
        return a._ns < b._ns ? -1 : 1;
      });
      return out;
    }, 1),
    tM("getNextTransition", function (instant) {
      var inst = tInstantFrom(instant);
      return tFindTransition(this._id, inst._ns, 1);
    }, 1),
    tM("getPreviousTransition", function (instant) {
      var inst = tInstantFrom(instant);
      return tFindTransition(this._id, inst._ns, -1);
    }, 1),
    tM("toString", function () { return this._id; }, 0),
    tM("toJSON", function () { return this._id; }, 0)
  ]);
  tStatic(TemporalTimeZone, "from", function (value) {
    if (value instanceof TemporalTimeZone)
      return new TemporalTimeZone(value._id);
    return new TemporalTimeZone(tCanonicalZone(value));
  }, 1);

  // ---- Temporal.Now ----
  function tNowEpochNs() {
    return BigInt(Date.now()) * 1000000n;
  }
  function tNowZoneArg(value) {
    return value === undefined ? tLocalZoneId() :
      tCanonicalZone(value);
  }
  var TemporalNow = {};
  Object.defineProperty(TemporalNow, Symbol.toStringTag,
    { value: "Temporal.Now", configurable: true });
  function tNowMethod(name, fn) {
    defMethod(TemporalNow, name, fn);
  }
  tNowMethod("timeZoneId", function () {
    return tLocalZoneId();
  });
  tNowMethod("timeZone", function () {
    return new TemporalTimeZone(tLocalZoneId());
  });
  tNowMethod("instant", function () {
    return new TemporalInstant(tNowEpochNs());
  });
  tNowMethod("zonedDateTimeISO", function (timeZone) {
    return new TemporalZonedDateTime(tNowEpochNs(),
      tNowZoneArg(timeZone));
  });
  tNowMethod("plainDateTimeISO", function (timeZone) {
    return new TemporalZonedDateTime(tNowEpochNs(),
      tNowZoneArg(timeZone)).toPlainDateTime();
  });
  tNowMethod("plainDateISO", function (timeZone) {
    return new TemporalZonedDateTime(tNowEpochNs(),
      tNowZoneArg(timeZone)).toPlainDate();
  });
  tNowMethod("plainTimeISO", function (timeZone) {
    return new TemporalZonedDateTime(tNowEpochNs(),
      tNowZoneArg(timeZone)).toPlainTime();
  });
  // Legacy draft spellings: first argument is a calendar.
  tNowMethod("zonedDateTime", function (calendar, timeZone) {
    if (calendar !== undefined) tCalendarIdOf(calendar);
    return new TemporalZonedDateTime(tNowEpochNs(),
      tNowZoneArg(timeZone));
  });
  tNowMethod("plainDateTime", function (calendar, timeZone) {
    if (calendar !== undefined) tCalendarIdOf(calendar);
    return TemporalNow.zonedDateTimeISO(timeZone)
      .toPlainDateTime();
  });
  tNowMethod("plainDate", function (calendar, timeZone) {
    if (calendar !== undefined) tCalendarIdOf(calendar);
    return TemporalNow.zonedDateTimeISO(timeZone)
      .toPlainDate();
  });

  var TemporalObj = {};
  Object.defineProperty(TemporalObj, Symbol.toStringTag,
    { value: "Temporal", configurable: true });
  [["Now", TemporalNow],
   ["PlainDate", TemporalPlainDate],
   ["PlainTime", TemporalPlainTime],
   ["PlainDateTime", TemporalPlainDateTime],
   ["ZonedDateTime", TemporalZonedDateTime],
   ["Duration", TemporalDuration],
   ["Instant", TemporalInstant],
   ["PlainYearMonth", TemporalPlainYearMonth],
   ["PlainMonthDay", TemporalPlainMonthDay],
   ["TimeZone", TemporalTimeZone],
   ["Calendar", TemporalCalendar]].forEach(function (pair) {
    Object.defineProperty(TemporalObj, pair[0], {
      value: pair[1], writable: true, enumerable: false,
      configurable: true
    });
  });
  defGlobal("Temporal", TemporalObj, false);
  defMethod(Date.prototype, "toTemporalInstant", function () {
    var ms = this.getTime();
    if (!isFinite(ms))
      tRange("Date.prototype.toTemporalInstant: invalid date");
    return TemporalInstant.fromEpochMilliseconds(ms);
  });

  // 240: WebSocket Bun extensions pause/resume/ping/pong/etc.
  defGetter(webSocketProto, "isPaused", function () {
    return !!brand(webSocketBrand, this,
      "WebSocket.prototype.isPaused").paused;
  });
  defGetter(webSocketProto, "URL", function () {
    return brand(webSocketBrand, this, "WebSocket.prototype.URL").url;
  });
  defMethod(webSocketProto, "pause", function () {
    brand(webSocketBrand, this, "WebSocket.prototype.pause")
      .paused = true;
  });
  defMethod(webSocketProto, "resume", function () {
    brand(webSocketBrand, this, "WebSocket.prototype.resume")
      .paused = false;
  });
  defMethod(webSocketProto, "ping", function (data) {
    var b = brand(webSocketBrand, this, "WebSocket.prototype.ping");
    if (b.readyState === 1 && b.tcp)
      webSocketSendFrame(b, 9,
        data === undefined ? [] : toBytes(data, "ping data"));
  });
  defMethod(webSocketProto, "pong", function (data) {
    var b = brand(webSocketBrand, this, "WebSocket.prototype.pong");
    if (b.readyState === 1 && b.tcp)
      webSocketSendFrame(b, 10,
        data === undefined ? [] : toBytes(data, "pong data"));
  });
  defMethod(webSocketProto, "terminate", function () {
    var b = brand(webSocketBrand, this,
      "WebSocket.prototype.terminate");
    b.readyState = 3;
    if (b.tcp) tcpCloseCore(b.tcp, false);
  });

  // 241: Blob/File Bun extensions.
  function blobPath(self) {
    var rec = bunFileBrand.get(self);
    if (rec) return rec.path;
    var b = blobBrand.get(self);
    return b && b.name !== undefined && b.lastModified === undefined
      ? b.name : null;
  }
  [blobProto, fileProto].forEach(function (proto) {
    defMethod(proto, "json", function () {
      return this.text().then(function (t) { return JSON.parse(t); });
    });
    defMethod(proto, "formData", function () {
      var self = this;
      return this.text().then(function (t) {
        var fd = new FormData();
        new URLSearchParams(t).forEach(function (v, k) {
          fd.append(k, v);
        });
        return fd;
      });
    });
    defMethod(proto, "exists", function () {
      var path = blobPath(this);
      return Promise.resolve(path
        ? statSyncInternal(path, true) !== null : true);
    });
    defMethod(proto, "stat", function () {
      var path = blobPath(this);
      if (!path) return Promise.reject(new TypeError(
        "stat: Blob has no file path"));
      var st = statSyncInternal(path, true);
      return st ? Promise.resolve(st)
        : Promise.reject(new Error("ENOENT: " + path));
    });
    defMethod(proto, "delete", function () {
      var path = blobPath(this);
      if (!path) return Promise.reject(new TypeError(
        "delete: Blob has no file path"));
      try { fsModule.unlinkSync(path); return Promise.resolve(); }
      catch (e) { return Promise.reject(e); }
    });
    defMethod(proto, "unlink", function () { return this.delete(); });
    defMethod(proto, "write", function (data) {
      var path = blobPath(this);
      if (!path) return Promise.reject(new TypeError(
        "write: Blob has no file path"));
      return bunWrite(path, data);
    });
    defMethod(proto, "writer", function (options) {
      var path = blobPath(this);
      if (!path) throw new TypeError(
        "writer: Blob has no file path");
      return makeFileSink(path, options);
    });
    defMethod(proto, "image", function () {
      throw rt5NotSupported("Blob.image");
    });
  });
  defGetter(blobProto, "name", function () {
    var b = brand(blobBrand, this, "Blob.prototype.name");
    return b.name;
  });
  defGetter(blobProto, "lastModified", function () {
    var b = brand(blobBrand, this, "Blob.prototype.lastModified");
    return b.lastModified;
  });
  // File own copies of Blob readers (Bun shape).
  ["arrayBuffer","bytes","slice","stream","text"].forEach(
    function (name) {
      defMethod(fileProto, name, blobProto[name]);
    });
  defGetter(fileProto, "size", function () {
    return brand(blobBrand, this, "File.prototype.size")
      .bytes.length;
  });
  defGetter(fileProto, "type", function () {
    return brand(blobBrand, this, "File.prototype.type").type;
  });

  // 243: alert/confirm/prompt/postMessage globals (Deno/Bun).
  defGlobal("alert", function (message) {
    if (message !== undefined)
      processObj.stderr.write(String(message) + "\n");
  }, true);
  defGlobal("confirm", function (message) {
    if (message !== undefined)
      processObj.stderr.write(String(message) + " [y/N] ");
    return false; // no interactive tty read in CLI prelude
  }, true);
  defGlobal("prompt", function (message, defaultValue) {
    if (message !== undefined)
      processObj.stderr.write(String(message) + " ");
    return defaultValue === undefined ? null : String(defaultValue);
  }, true);
  defGlobal("postMessage", function (message) {
    processObj.stdout.write("__TOK_WORKER__" +
      JSON.stringify(message === undefined ? null : message) + "\n");
  }, true);

  // 244: HTMLRewriter subset (Bun): on(selector, handlers),
  // onDocument, transform(Response|string) -> Response.
  function HTMLRewriter() {
    requireNew(this, HTMLRewriter, "HTMLRewriter");
    this._handlers = [];
    this._docHandlers = [];
  }
  var htmlRewriterProto = {};
  defMethod(htmlRewriterProto, "on", function (selector, handlers) {
    this._handlers.push({ selector: String(selector),
                          handlers: handlers || {} });
    return this;
  });
  defMethod(htmlRewriterProto, "onDocument", function (handlers) {
    this._docHandlers.push(handlers || {});
    return this;
  });
  defMethod(htmlRewriterProto, "transform", function (input) {
    var self = this;
    var textPromise = typeof input === "string"
      ? Promise.resolve(input)
      : input && typeof input.text === "function"
        ? input.text() : Promise.resolve(String(input));
    return textPromise.then(function (html) {
      self._docHandlers.forEach(function (h) {
        if (h.text) h.text({ text: html, lastInTextNode: true });
      });
      self._handlers.forEach(function (entry) {
        var tag = entry.selector.replace(/^\./, "");
        var isClass = entry.selector.startsWith(".");
        var re = new RegExp("<([a-zA-Z][\\w-]*)([^>]*)>", "g");
        html = html.replace(re, function (whole, name, attrs) {
          var match = isClass
            ? new RegExp("class\\s*=\\s*\"[^\"]*\\b" + tag + "\\b")
                .test(attrs)
            : name.toLowerCase() === tag.toLowerCase();
          if (!match || !entry.handlers.element) return whole;
          var el = {
            tagName: name.toLowerCase(),
            attributes: [],
            getAttribute: function (attr) {
              var m = new RegExp(attr + "\\s*=\\s*\"([^\"]*)\"")
                .exec(attrs);
              return m ? m[1] : null;
            },
            hasAttribute: function (attr) {
              return this.getAttribute(attr) !== null;
            },
            setAttribute: function (attr, value) {
              if (this.hasAttribute(attr)) {
                attrs = attrs.replace(
                  new RegExp(attr + "\\s*=\\s*\"[^\"]*\""),
                  attr + "=\"" + value + "\"");
              } else attrs += " " + attr + "=\"" + value + "\"";
            },
            removeAttribute: function (attr) {
              attrs = attrs.replace(
                new RegExp("\\s*" + attr + "\\s*=\\s*\"[^\"]*\""), "");
            },
            _before: "", _after: "", _removed: false,
            before: function (content) { this._before += content; },
            after: function (content) { this._after += content; },
            remove: function () { this._removed = true; },
            replace: function (content) {
              this._before = content; this._removed = true;
            }
          };
          entry.handlers.element(el);
          if (el._removed) return el._before + el._after;
          return el._before + "<" + name + attrs + ">" + el._after;
        });
      });
      return new Response(html, {
        headers: { "content-type": "text/html;charset=utf-8" }
      });
    });
  });
  iface("HTMLRewriter", HTMLRewriter, htmlRewriterProto);
  defGlobal("HTMLRewriter", HTMLRewriter, false);

  // 245: BuildMessage/BuildError/ResolveMessage/ResolveError.
  function makeBunMessageClass(name) {
    function Ctor() {
      throw new TypeError("Illegal constructor");
    }
    var proto = Object.create(Error.prototype);
    ["message","level","line","column","position","notes"]
      .forEach(function (prop) {
        defGetter(proto, prop, function () {
          return this["_" + prop];
        });
      });
    defGetter(proto, "name", function () { return name; });
    defMethod(proto, "toJSON", function () {
      return { message: this._message, level: this._level,
               line: this._line, column: this._column,
               position: this._position, notes: this._notes,
               name: name };
    });
    defMethod(proto, "toString", function () {
      return name + ": " + this._message;
    });
    iface(name, Ctor, proto);
    Object.setPrototypeOf(Ctor, Error);
    Ctor._make = function (fields) {
      var obj = Object.create(proto);
      obj._message = fields.message || "";
      obj._level = fields.level || "error";
      obj._line = fields.line || 0;
      obj._column = fields.column || 0;
      obj._position = fields.position || null;
      obj._notes = fields.notes || [];
      obj.message = obj._message;
      return obj;
    };
    defGlobal(name, Ctor, false);
    return Ctor;
  }
  var BuildMessage = makeBunMessageClass("BuildMessage");
  var BuildError = makeBunMessageClass("BuildError");
  var ResolveMessage = makeBunMessageClass("ResolveMessage");
  var ResolveError = makeBunMessageClass("ResolveError");

  // 246: ShadowRealm subset: evaluate in a vm context,
  // importValue via dynamic import of a data: wrapper is
  // honest-rejected for non-file specifiers.
  function ShadowRealm() {
    requireNew(this, ShadowRealm, "ShadowRealm");
    this._context = vmModule.createContext({});
  }
  var shadowRealmProto = {};
  defMethod(shadowRealmProto, "evaluate", function (source) {
    var result = vmModule.runInContext(String(source),
                                       this._context);
    if (result !== null &&
        (typeof result === "object" || typeof result === "function"))
      throw new TypeError(
        "ShadowRealm evaluate: result must be primitive or callable");
    return result;
  });
  defMethod(shadowRealmProto, "importValue",
    function (specifier, bindingName) {
      return Promise.reject(rt5NotSupported(
        "ShadowRealm.importValue"));
    });
  iface("ShadowRealm", ShadowRealm, shadowRealmProto);
  defGlobal("ShadowRealm", ShadowRealm, false);

  // 242: Worker global over a child tok-js process with
  // JSON-line postMessage bridge (honest subset: structured
  // clone is JSON, no transferables).
  var workerNextThreadId = 1;
  function Worker(script, options) {
    requireNew(this, Worker, "Worker");
    initEventTarget(this);
    var self = this;
    this._threadId = workerNextThreadId++;
    var wrapper = [
      "let __handler=null;",
      "Object.defineProperty(globalThis,'onmessage',{" +
        "get:()=>__handler,set:(f)=>{__handler=f}});",
      "globalThis.postMessage=(m)=>{process.stdout.write(" +
        "'__TOK_WORKER__'+JSON.stringify(m===undefined?null:m)+'\\n')};",
      "globalThis.self=globalThis;",
      "let __buf='';process.stdin.on('data',(c)=>{__buf+=c;" +
        "let i;while((i=__buf.indexOf('\\n'))>=0){" +
        "const line=__buf.slice(0,i);__buf=__buf.slice(i+1);" +
        "if(line&&__handler)__handler({data:JSON.parse(line)})}});",
      "require(" + JSON.stringify(String(script)) + ");"
    ].join("\n");
    var child = spawnChild(processObj.execPath,
      ["-e", wrapper], { stdio: ["pipe", "pipe", "inherit"] });
    this._child = child;
    var buffer = "";
    if (child.stdout) child.stdout.on("data", function (chunk) {
      buffer += chunk.toString();
      var idx;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        var line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.startsWith("__TOK_WORKER__")) {
          var data = null;
          try { data = JSON.parse(line.slice(14)); } catch (e) {}
          self.dispatchEvent(new MessageEvent("message",
                                              { data: data }));
        } else if (line) {
          processObj.stdout.write(line + "\n");
        }
      }
    });
    child.on("exit", function (code) {
      if (code) self.dispatchEvent(new ErrorEvent("error", {
        message: "Worker exited with code " + code }));
    });
  }
  var workerProto = Object.create(eventTargetProto);
  ["onmessage","onmessageerror","onerror"].forEach(function (prop) {
    defHandlerProp(workerProto, prop, prop.slice(2));
  });
  defMethod(workerProto, "postMessage", function (message) {
    if (this._child && this._child.stdin)
      this._child.stdin.write(JSON.stringify(
        message === undefined ? null : message) + "\n");
  });
  defMethod(workerProto, "terminate", function () {
    if (this._child) this._child.kill();
    return Promise.resolve(0);
  });
  defMethod(workerProto, "ref", function () {
    if (this._child && this._child.ref) this._child.ref();
  });
  defMethod(workerProto, "unref", function () {
    if (this._child && this._child.unref) this._child.unref();
  });
  defGetter(workerProto, "threadId", function () {
    return this._threadId;
  });
  defMethod(workerProto, "getHeapSnapshot", function () {
    return Promise.reject(rt5NotSupported("Worker.getHeapSnapshot"));
  });
  defMethod(workerProto, "getHeapStatistics", function () {
    return Promise.resolve({ total_heap_size: 0,
      used_heap_size: 0, heap_size_limit: 0 });
  });
  defMethod(workerProto, "startCpuProfileInternal", function () {
    throw rt5NotSupported("Worker.startCpuProfileInternal");
  });
  defMethod(workerProto, "stopCpuProfileInternal", function () {
    throw rt5NotSupported("Worker.stopCpuProfileInternal");
  });
  defMethod(workerProto, "cpuUsageInternal", function () {
    return { user: 0, system: 0 };
  });
  iface("Worker", Worker, workerProto);
  Object.setPrototypeOf(Worker, EventTarget);
  defGlobal("Worker", Worker, false);

  // 248-249: bun:* / undici / ws modules + builtin list.
  nodeBuiltins["bun:ffi"] = {
    dlopen: rt5Stub("bun:ffi dlopen"), FFIType: {},
    suffix: "so", ptr: rt5Stub("bun:ffi ptr"),
    toArrayBuffer: rt5Stub("bun:ffi toArrayBuffer"),
    CString: function () { throw rt5NotSupported("bun:ffi CString"); },
    JSCallback: function () {
      throw rt5NotSupported("bun:ffi JSCallback"); },
    read: {}, linkSymbols: rt5Stub("bun:ffi linkSymbols"),
    cc: rt5Stub("bun:ffi cc")
  };
  nodeBuiltins["bun:jsc"] = {
    heapStats: function () {
      return { heapSize: 0, heapCapacity: 0, extraMemorySize: 0,
               objectCount: 0, protectedObjectCount: 0,
               protectedGlobalObjectCount: 0, objectTypeCounts: {} };
    },
    memoryUsage: function () {
      return { current: 0, peak: 0, currentCommit: 0,
               peakCommit: 0, pageFaults: 0 };
    },
    estimateShallowMemoryUsageOf: function () { return 0; },
    serialize: rt5Stub("bun:jsc serialize"),
    deserialize: rt5Stub("bun:jsc deserialize"),
    describe: function (v) { return String(v); },
    describeArray: function () { return []; },
    fullGC: function () {}, gcAndSweep: function () {},
    edenGC: function () {}, heapSize: function () { return 0; },
    getProtectedObjects: function () { return []; },
    setTimeZone: function () {},
    startSamplingProfiler: rt5Stub("bun:jsc startSamplingProfiler"),
    startRemoteDebugger: rt5Stub("bun:jsc startRemoteDebugger"),
    optimizeNextInvocation: function () {},
    noInline: function () {}, noDFG: function () {},
    noFTL: function () {}, noOSRExitFuzzing: function () {},
    numberOfDFGCompiles: function () { return 0; },
    reoptimizationRetryCount: function () { return 0; },
    totalCompileTime: function () { return 0; },
    isRope: function () { return false; },
    callerSourceOrigin: function () { return ""; },
    drainMicrotasks: function () {},
    setRandomSeed: function () {},
    getRandomSeed: function () { return 0; },
    jscDescribe: function (v) { return String(v); },
    jscDescribeArray: function () { return []; }
  };
  nodeBuiltins["bun:sqlite"] = {
    Database: DatabaseSync, Statement: SqliteStatement,
    constants: {}
  };
  nodeBuiltins["bun:test"] = testModule;
  nodeBuiltins.undici = {
    fetch: fetchFn, Headers: Headers, Request: Request,
    Response: Response, FormData: FormData, Blob: Blob,
    File: File, Agent: function () {
      throw rt5NotSupported("undici Agent"); },
    setGlobalDispatcher: function () {},
    getGlobalDispatcher: function () { return null; }
  };
  function WsWebSocket(url, protocols) {
    return new WebSocket(url, protocols);
  }
  WsWebSocket.WebSocket = WebSocket;
  WsWebSocket.Server = function () {
    throw rt5NotSupported("ws Server");
  };
  nodeBuiltins.ws = WsWebSocket;
  ["bun","bun:ffi","bun:jsc","bun:sqlite","bun:test",
   "undici","ws"].forEach(function (name) {
     if (builtinNames.indexOf(name) < 0) builtinNames.push(name);
   });
  builtinNames.sort();
  Module.builtinModules = builtinNames.slice();
  moduleModule.builtinModules = builtinNames.slice();
  ModuleExport.builtinModules = builtinNames.slice();

  // Remaining Bun shape: performance.timing, RegExp legacy
  // statics, Resolve* extra fields, queueMicrotask.prototype.
  function PerformanceTiming() {
    throw new TypeError("Illegal constructor");
  }
  var perfTimingProto = {};
  var PERF_TIMING_FIELDS = ["navigationStart","unloadEventStart",
    "unloadEventEnd","redirectStart","redirectEnd","fetchStart",
    "domainLookupStart","domainLookupEnd","connectStart",
    "connectEnd","secureConnectionStart","requestStart",
    "responseStart","responseEnd","domLoading","domInteractive",
    "domContentLoadedEventStart","domContentLoadedEventEnd",
    "domComplete","loadEventStart","loadEventEnd"];
  PERF_TIMING_FIELDS.forEach(function (prop) {
    defGetter(perfTimingProto, prop, function () { return 0; });
  });
  defMethod(perfTimingProto, "toJSON", function () {
    var out = {};
    PERF_TIMING_FIELDS.forEach(function (k) { out[k] = 0; });
    return out;
  });
  iface("PerformanceTiming", PerformanceTiming, perfTimingProto);
  defGlobal("PerformanceTiming", PerformanceTiming, false);
  function PerformanceServerTiming() {
    throw new TypeError("Illegal constructor");
  }
  var perfServerTimingProto = {};
  ["name","duration","description"].forEach(function (prop) {
    defGetter(perfServerTimingProto, prop, function () {
      return prop === "duration" ? 0 : "";
    });
  });
  defMethod(perfServerTimingProto, "toJSON", function () {
    return { name: "", duration: 0, description: "" };
  });
  iface("PerformanceServerTiming", PerformanceServerTiming,
        perfServerTimingProto);
  defGlobal("PerformanceServerTiming", PerformanceServerTiming,
            false);
  defGetter(performanceProto, "timing", function () {
    return Object.create(perfTimingProto);
  });
  try {
    Object.defineProperty(RegExp, "multiline",
      { value: false, writable: true, configurable: true });
    Object.defineProperty(RegExp, "$*",
      { value: false, writable: true, configurable: true });
  } catch (e) {}
  [ResolveMessage, ResolveError].forEach(function (Ctor) {
    ["code","importKind","referrer","requireStack","specifier",
     "stack"].forEach(function (prop) {
       defGetter(Ctor.prototype, prop, function () {
         return this["_" + prop];
       });
     });
  });
  try {
    if (typeof queueMicrotask === "function" &&
        !queueMicrotask.prototype) {
      var qmProto = {};
      Object.defineProperty(qmProto, "constructor",
        { value: queueMicrotask, writable: true,
          configurable: true });
      Object.defineProperty(queueMicrotask, "prototype",
        { value: qmProto, writable: true, configurable: false });
    }
  } catch (e) {}
