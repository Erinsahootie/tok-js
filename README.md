# tok-js

A JavaScript engine written in [Tok](https://github.com/Erinsahootie/tok-lang),
built to be fast and embeddable — the long-term home is Pluto (the maintainer's
from-scratch Rust browser), where tok-js replaces QuickJS-NG and brings a JIT.

`js.tok` is the whole engine (one Tok file). `cli.tok` is the CLI
host: it installs the runtime prelude (`runtime/prelude.js`
WinterTC core + `runtime/node_compat.js` Node compat spliced
into the same closure at build time) and drives the event loop.
`jit_shim.c` is the C host shim (JIT trampoline + CLI host ops
9000–9099: clock, sleep, random, fetch via libcurl, compression
via zlib, process/fs/dns/signals for Node compat).

## Build & run

```sh
./build.sh                 # tokc cli.tok -> tok-js.s, clang + shim -> tok-js.elf
./tok-js.elf file.js       # CommonJS (require/module/__dirname),
                           # or ES module if it uses import/export
./tok-js.elf file.mjs      # ES module; node:/bare/relative imports
./tok-js.elf file.cjs      # CommonJS
./tok-js.elf -e 'console.log(process.platform)' [args...]
python3 tests/run.py       # differential tests vs Node
python3 tests/runtime/run.py  # WinterTC + Node compat vs Node + Bun
python3 bench/run.py       # benchmarks vs Node
```

Binary is ~2.3 MB. Startup was ~65 ms after RT1 (empty `-e`,
sandbox); the RT4 Node-compat layer roughly doubles the prelude
(~385 KB of JS parsed/compiled per run, ~0.45 s user time
measured on a loaded sandbox) — lazy-loading it or a startup
snapshot is the obvious follow-up. No JIT warmup, no snapshot.

## CLI runtime (WinterTC core, RT1 2026-12-18)

The CLI is a WinterTC / ECMA-429-shaped local runtime, not just
a bare engine. `cli.tok` installs `runtime/prelude.js` (embedded
into the C shim by `scripts/gen_runtime_prelude.py` at build
time) before user code; the prelude captures the `__tokHost`
bridge (CLI ops 9000–9099 in `jit_shim.c`) and deletes the
global, so scripts cannot reach host ops directly. The event
loop runs one macrotask per host call (`__tokLoopStep`, captured
by handle before user code), with the engine draining
microtasks between tasks; timers, channel messages and fetch
completions keep the process alive until drained, then it
exits 0. Uncaught throws and unhandled rejections exit 1
(rejection events fire first; `preventDefault()` keeps the
process alive, Deno-shaped).

Present: console (format specifiers, count/time/group/table/
assert/dir/trace), timers, `atob`/`btoa`, TextEncoder/Decoder
(+ streams), typed arrays / ArrayBuffer / DataView,
`structuredClone`, URL/URLSearchParams/URLPattern,
Headers/Request/Response/`fetch` (real network via libcurl on
a worker thread; `data:`/`blob:` too), Blob/File/FormData,
AbortController/AbortSignal, Event/EventTarget/CustomEvent/
MessageEvent/ErrorEvent/PromiseRejectionEvent, DOMException
(`instanceof Error`), Crypto (`getRandomValues`, `randomUUID`,
`subtle.digest` SHA-1/256/384/512 plus symmetric
SubtleCrypto: HMAC, AES-GCM/CBC/CTR/KW, PBKDF2, HKDF),
WebSocket client (`ws://`; `wss://` has no TLS client yet),
navigator.locks, scheduler.postTask/yield,
PerformanceObserver (mark/measure), performance.now/timeOrigin
+ mark/measure, `navigator.userAgent` (`tok-js/0.8.0`),
MessageChannel/MessagePort, BroadcastChannel (same-process),
Readable/Writable/Transform streams, Compression/
DecompressionStream (zlib), `self`, `reportError`, `onerror`/
`onunhandledrejection`/`onrejectionhandled`.

Honest partials: no WebAssembly (RT3 decision), BYOB readers
throw TypeError, asymmetric SubtleCrypto is
NotSupportedError, fetch/compression bodies are buffered whole
(not incremental), URLPattern grammar is the common subset,
`console.trace` has no stack (engine keeps
none). The CLI is a local runtime: fetch/network are host
powers by design, no sandbox claim.

## Node compat (RT4, 2026-12-18, CLI only)

`runtime/node_compat.js` is spliced into the prelude closure by
`scripts/gen_runtime_prelude.py`, sharing host ops (9010–9099),
timers, typed arrays and inspect with the WinterTC layer.
Present: `process` (argv/env/cwd/chdir/exit/exitCode/platform/
arch/version/versions/pid/ppid/stdin/stdout/stderr/nextTick/
hrtime/memoryUsage/cpuUsage/uptime/kill/umask, exit/beforeExit/
uncaughtException/unhandledRejection/warning/signal events),
`Buffer` (Uint8Array subclass; utf8/utf16le/latin1/ascii/base64/
base64url/hex, alloc/concat/slice-sharing/int+float+BigInt
read/write), `setImmediate` + Timeout objects (ref/unref/
hasRef/refresh; timers now return objects like Node/Bun, not
WinterTC numbers), CommonJS `require` (relative/absolute/bare
`node_modules` walk, package.json `main`/`exports` conditions,
JSON, cache, circular partial exports, `module`/`exports`/
`__dirname`/`__filename`, `createRequire`), ESM `node:` and
bare specifiers + CJS/JSON interop + `import.meta.url` as a
`file://` URL, and builtins: fs (sync/callback/promises,
streams, Stats/Dirent, FileHandle basics), path (posix + win32
shape), os, events/EventEmitter, stream (Readable/Writable/
Duplex/Transform/PassThrough/pipeline/finished/from, async
iteration), util (format/inspect/promisify/callbackify/types),
url (fileURLToPath/pathToFileURL), timers + timers/promises,
assert, querystring, string_decoder, zlib (sync/callback/
streams over host zlib), crypto random family, dns.lookup,
http client (via fetch) and http server, net TCP
server/client, child_process spawn/exec/sync variants,
node:test basic runner, crypto hashes/HMAC/ciphers/scrypt,
url domainToASCII/domainToUnicode + punycode, tty,
readline basics, vm contexts/Script (shared intrinsics, no
separate realm), callable stream/module exports,
worker_threads/async_hooks/perf_hooks shapes.

Honest stubs (`ERR_NOT_IMPLEMENTED`, never silent):
https server, tls/http2/dgram/cluster, fs.watch, Worker,
child_process fork IPC, node:test run() file runner. Async fs
is callback-queued but the IO is synchronous on the main
thread (no threadpool). `require()` of an ES module throws
`ERR_REQUIRE_ESM`; non-literal dynamic `import()` of a
not-yet-loaded file cannot resolve (no engine host-retry hook;
literal dynamic imports are prefetched). `process.versions.node`
reports the tok-js version, not a Node version. Page scope in
Pluto gains none of this — Pluto keeps its own prelude and
never links the CLI shim; RT4's only `js.tok` changes are a
`var`-hoisting fix (block/for `var` now binds the function
slot, exposed by the CJS wrapper) and a `CAP_STR` raise.
Detail + differential counts: `docs/RUNTIME-COMPAT.md` RT4.

## Embedding (the Pluto shape)

```tok
use "js.tok"
fn main() -> i64 !io {
  jsInit()
  jsEval("var counter = 41; function bump() { return ++counter; }")
  jsEval("console.log(bump(), bump());")   // globals persist across evals
  ret 0
}
```

`embed_example.tok` is a working host; `tests/host.tok` exercises the
full host ABI. API: `jsInit()` once (idempotent), `jsEval(src) -> bool`
per script, `jsEvalClassicAwait(src) -> bool` for a sloppy
global-scope script with top-level await (Pluto's
`EvalKind::ClassicAwait`; runs to settlement draining microtasks,
kind 6 if still pending on a host event, resuming on resolve +
drain), `jsDrainJobs() -> i64` to drain the microtask queue
explicitly (returns how many jobs ran), and
`jsHasUnhandledRejection() -> bool` (see Promise below). No main-only
assumptions in the engine. **`jsReset()`** gives a fresh realm in the
same process (navigation): all pools/scalars rewind to pre-init,
JIT native code is freed (host extern `tok_jit_free_all`, provided
by `jit_shim.c` and Pluto's Rust host), builtins re-register;
globals (incl. non-configurable), prototype pollution, evaluated
modules and symbols are fresh, host budgets and RNG state survive.
Task-boundary only (dies mid-eval); the host must not hold engine
ids across a reset (they rewind and would alias), and must re-run
any prelude it installed. One live realm at a time still —
simultaneous realms need a process each (Pluto's renderer is
process-per-tab). Scalar assignments are generated:
`scripts/gen_js_reset.py` after adding a top-level global
(`--check` verifies).

**`jsSnapshotSave()` / `jsSnapshotRestore()`** snapshot the
post-init (+ host prelude) realm to a host-owned byte blob
and restore it by memcpy, so navigation reset and realm
creation skip prelude reinstall (~3 ms restore vs ~190 ms
reinstall, debug). Generated pool/scalar tables
(`scripts/gen_js_snapshot.py`, drift-guarded: every pool
classified slice/full/skip); JIT native code is freed on
restore and recompiles lazily, host budgets/RNG survive,
host state is never in the blob. The host provides
`pluto_snap_clear/rewind/write/read` byte-stream externs
(`jit_shim.c` for the CLI; Pluto validates magic/version/
build-hash/checksum and persists the blob cross-process).

**Errors return, they don't exit.** Parse errors (including invalid
regex literals), uncaught exceptions, deadline interrupts and memory
limits all make `jsEval` return `false` with `jsLastErrorKind()`
(1 exception, 2 parse/link, 3 deadline, 4 memory,
5 unhandled rejection, 6 module still pending — see Modules)
and `jsLastError(buf)` set; the realm stays usable for the next
script. The CLI prints the message to stderr and exits 1, as before.
Live-set pool exhaustion is a catchable RangeError (reserved OOM
object, dummy ids; Pluto deopts the tab if it escapes a page
script). Only internal invariants still exit the process.
The script **completion value** (last expression statement) is
available as `jsCompletionTag/Num/Obj()`; inside a JIT'd loop it is
not updated per iteration. **Budgets:** `jsSetDeadlineMs(ms)` arms a
per-`jsEval`/`jsDrainJobs` wall-clock budget (VM tick checks plus a
JIT back-edge counter that bails to the interpreter for the exact
check; the interrupt is uncatchable), `jsSetMemoryLimit(bytes)` caps
the `jsMemoryUsed()` arena estimate (checked on VM ticks — a coarse
guard, not an allocator cap; long builtin loops like regex/sort are
not deadline-checked). **Console:** `console.log/info/debug/warn/error`
format exactly as before (inspect, space-joined) and hand the line,
without trailing newline, to the host extern
`pluto_console(level, msg)` (0 log, 1 info, 2 debug, 3 warn,
4 error); `jit_shim.c` prints it (warn/error to stderr, like Node),
Pluto captures it.

**Arena discipline:** built with `tokc --arena-mib 288` (Pluto's
build.rs and build.sh both pass it); static pools ~247 MiB leave
~9 MiB of scratch headroom, so scratch `alloc()`s during compilation and
execution (closure capture tables, inspect buffers, host-string
buffers, for-in key sets) are freed by `arena_mark`/`arena_reset`
at every host entry (`jsEval`/`jsEvalClassicAwait`/`jsModuleEval`/
`jsModuleStart`/`jsModulePoll`/`jsDrainJobs`) and at the big
local sites. Before this, ~200 closure compiles or ~40 for-in
executions per process exhausted the arena (`trap: arena
exhausted`, a hang, not a return) — found by the Pluto realm
suite, pinned by an arena-stability check in `tests/host.tok`.
Everything JS-visible lives in the static pools, so no allocation
escapes an eval; nested entries stack their marks.

**Task/microtask contract:** one `jsEval` is one task — the script runs,
then promise microtasks drain before `jsEval` returns, matching
Node/browser ordering (sync code first, then reactions, including jobs
queued by jobs). A host that queues jobs outside `jsEval` (e.g. a DOM
event callback in Pluto) calls `jsDrainJobs()` at its own task boundary;
after a `jsEval` it normally returns 0. If the script itself throws,
queued microtasks are *not* drained by that `jsEval` (Node exits without
running them); they stay queued for a host `jsDrainJobs()`.

For Pluto (Rust host): the same seam is `jsInit`/`jsEval` plus the JIT
trampoline (`tok_jit_alloc`/`tok_jit_seal`/`tok_jit_call2`/`tok_libm_addr`)
and `pluto_console`, which Rust provides natively. **DOM family 1**
(window/document/location/navigator basics) is built the same way:
the engine exposes one non-enumerable bridge builtin, `__tokHost(op, …)`,
which crosses to `pluto_host_*` host externs (title/url/navigate/reload/
userAgent/language/online/readyState/windowName); Pluto's JS prelude
captures the bridge in a closure, deletes the global, and defines the
family objects over it, so identity (`window === globalThis`,
`window.location === document.location`), live getters, navigation
recording and host-fired events all live in the prelude + Rust host
state, not in the engine. The CLI shim provides inert host defaults
(empty title, `about:blank`, online) for those ops and installs
its own runtime prelude instead (above), so the CLI has no
`window`/`document`. Later DOM families reuse the bridge
pattern; the engine itself stays host-agnostic.

## Architecture

- **Lexer + Pratt parser** → AST node pool. Constant folding for literal
  binary ops. Classes desugar to constructor + prototype assignments.
- **Bytecode compiler** → flat op/arg arrays. Scope resolution, upvalue
  analysis, hoisting, block `let`/`const`, tail calls, jump threading,
  `try`/`catch`/`finally` compiled on every exit path, switch fallthrough.
- **Superinstructions** for hot loop shapes: `s += i`, `s += const`,
  `i < const` + branch, `i++` + jump, `a[i].x` — one dispatch instead of 3–4.
- **Stack VM** with hot ops inline in the dispatch loop (locals, const,
  numeric add/compare, branches, calls, property load) and slow paths in
  `vmSlow`. Values are tag/f64/id triples in parallel arrays (Tok has no
  bit ops or bitcast, so NaN-boxing is out; triples are the honest design).
- **Hidden classes (shapes)** with transition cache + **inline caches** on
  property loads, global loads, and method calls (own/direct-prototype
  function slot or array/string builtin id, validated by receiver shape
  and a builtin-prototype epoch), keyed by shape id at the call site.
- **String interning** for identifiers/keys; **rope strings** for large
  concatenations (O(1) concat, flatten on demand); shortest round-trip
  number formatting matching Node exactly (`0.1+0.2`, `1e+21`, `-0`, …).
- **Elements kinds** (V8-style, widening only): packed-double arrays
  store raw f64s in a dedicated region (no per-element value triple,
  nothing for the GC to mark; empty arrays start here), packed-general
  arrays store value ids, holey-general arrays store value ids with
  -1 for a hole. Storing a non-number materialises triples; creating
  a hole (elision, `delete`, length growth, sparse store) widens to
  holey; filling holes never narrows. Holes are absent elements,
  distinct from present `undefined` everywhere it matters (`in`,
  `hasOwnProperty`, `Object.keys`, forEach/map/filter/some/every/
  reduce skipping, map preserving holes, find/findIndex visiting
  undefined, indexOf skipping vs includes treating as undefined,
  join/JSON/inspect `<1 empty item>`), including prototype-chain
  values for holes and out-of-bounds reads. Kind is re-read on every
  callback iteration, so a callback that stores a string or deletes
  an element mid-map is honoured from the next element. The JIT
  reads packed doubles directly from the f64 region; holey arrays
  bail to the interpreter. Funding the 4 MiB double region inside
  the 64 MiB arena cost half the general element region
  (512k -> 256k slots) and 2 MiB of string-byte pool (16 -> 14 MiB).
- **Mark-sweep GC** over stack/frames/envs/consts/temp roots, promise
  reactions/jobs and prototypes; free lists for
  values/cells/envs/objects/strings; size-class region allocator with
  splitting for property/element/env-cell/double storage. Marks are
  epoch-stamped bytes (no O(pool) clear per collection; allocation
  clears the reused id's byte, a full clear happens only on epoch
  wrap every 255 collections). Collection runs at pool/region
  exhaustion and at task boundaries (eval/host-call/drain exit)
  once ~8k bump allocations have accumulated, which bounds
  high-water growth during host-callback loops; the byte pool is
  a size-class free-list allocator, so dead string bytes recycle
  instead of bumping to the cap. Profiling the gc bench showed the collector
  itself was ~5% of the time (15 collections, ~230 mark visits each,
  sweep ~1 iteration per allocation), so there is deliberately no
  generational/incremental tier yet: write barriers everywhere would
  cost more than the sweep they save at these pool sizes. The win
  was allocation-path work (below). Limits, honestly: pauses are
  full mark-sweep over the live graph plus pool sweep, string bytes
  are never compacted (12.5 MiB pool, free-list recycled),
  live-object/value/string caps are hard (262k objects, 1.31M
values, 262k strings, 24 MiB string bytes), and
  WeakMap/WeakSet retain entries until
  deleted (no ephemerons, no FinalizationRegistry). Everything lives
  in Tok's 288 MiB arena (`--arena-mib 256`) — no malloc.
- **Allocation fast paths**: object literals with all-static keys get
  their final hidden class at compile time and allocate object + prop
  region once, storing values straight into slots (duplicate keys
  keep the first slot; spread/computed/`__proto__` keep the general
  path); array literals without spread/holes allocate the
  packed-double region once at final length and store directly,
  widening once if a non-number appears; property adds
  (`o.x = v`, constructors) have a monomorphic add-property inline
  cache (pre-shape -> post-shape, inline region growth, plain
  objects only); small string concat builds directly in the byte
  pool (flat+flat and flat+integer skip the string-builder copy and
  the intermediate number string), and flat strings are no longer
  hashed on creation (the hash was never read).
- **Closures** via cells, with **escape analysis**: only locals a nested
  closure actually captures live in cells (surviving frame return);
  uncaptured locals are plain value triples in their frame slot — no
  cell/value allocation or free per call, no double deref on load/store.
  Args are read in place into slots (only rest/`arguments` copy aside).
  `let`/`const` get fresh per-iteration bindings when captured
  (for/for-of/block/catch), matching Node. Exceptions thrown inside a
  builtin callback (map/filter/reduce/sort/…) stop at a barrier in
  `callSync` and propagate to the caller's catch instead of the
  builtin iterating on.
- **RegExp** backtracking engine (pattern AST → instruction program →
  explicit-stack VM) with a step limit, first-char/required-char
  prefilters, and a one-entry compiled-program cache.

## JIT (stage 2, x86-64)

The JIT emits x86-64 only. `jsSetJitEnabled(0)` /
`jsJitEnabled()` gate every JIT entry point (function tier,
loop OSR, array-callback batch) for interpreter-only hosts;
the interpreter is the full numeric fallback, differentially
proven against Node with the JIT forced off
(`TOK_JS_NO_JIT=1`, differential suite all-pass both ways).
Hosts must call it before evaluating code on non-x86-64:
the CLI does so via `tok_jit_supported()` in `jit_shim.c`
(1 on `__x86_64__`, else 0), so the riscv64-linux build runs
interpreter-only by default. Default is on, so Pluto/CLI on
x86-64 are unchanged. The flag is a host/architecture
property: not reset by realm reset, not in snapshots.

Hot functions and hot loops compile to native code, emitted byte-by-byte
from Tok (no bit ops in Tok — immediates are encoded with division/modulo):

- **Triggers:** function on first call if it contains a loop, else after
  100 calls; loop OSR after 200 back-edges (top-level loops included).
- **Eligible subset:** numeric locals/params, object params/locals read
  through shape-guarded property loads, array index/length guards,
  numeric globals, Math.* intrinsics, arithmetic/comparisons/branches/
  loops/superinstructions, self-recursion (native call), tail self-calls
  (jump), arrow functions, boolean returns, and numeric **upvalues**
  (captured cells passed by address, entry-guarded to hold numbers;
  upvalue-storing code with guard sites or loops is rejected, since a
  bail restarts the call). Kind inference (num/obj/bool/Math/self) over
  locals + operand stack; anything else (`this`, `arguments`, rest,
  heap stores, string ops) stays interpreted. Every call shape tries
  the JIT — plain, method, computed `obj[k](…)`, and builtin callbacks
  via `callSync` (extra callback args beyond the parameter count are
  ignored, as in JS).
- **Guards & deopt:** property loads check the hidden-class shape
  (monomorphic, then polymorphic up to 4 shapes fed by bailout feedback)
  and that the value is a number; array accesses check kind, integer
  index and bounds; Math calls check `Math` and the builtin are
  unmodified. Guard failure bails through a status block: function mode
  restarts the whole call in the interpreter (the subset is side-effect
  free, so restart is exact); OSR mode writes back locals + operand
  stack and resumes at the guard site pc (deopt metadata records stack
  kinds/provenance per site). Recompiles are capped (5); repeat
  guard-failers are blacklisted to the interpreter. Never wrong answers:
  `delete`, null/string assignment, shape changes and prototype tricks
  all bail to the interpreter.
- **Math intrinsics:** sqrt/abs/floor/ceil/trunc/sign/min/max inline
  (exact NaN/-0 semantics), round/log/exp/trig via libm through the
  shim with JS edge-case wrappers (`Math.pow(1, NaN)` is NaN,
  `Math.round(-0.5)` is -0). `Math.imul`/`Math.clz32` compile to
  cvttsd2si + imul/bsr behind a |arg| < 2^63 / not-NaN guard that
  bails to the interpreter for exact ToInt32 on huge/inf/NaN inputs.
  `Math.pow` has exact small-exponent specials (0, 1, 2, -1, 0.5 —
  including `pow(-0, 0.5)` being +0, not sqrt's -0) before libm.
  `%` and `**` also compile. The interpreter has a Math fast path
  (cached slot + builtin-id validation, numeric args) so interpreted
  `Math.floor(x)` loops skip method-call dispatch; overwriting or
  deleting a Math builtin misses it, as it should. The interpreter
  paths call Tok's math builtins (hardware sqrt/fabs/floor/ceil/
  trunc/fmin/fmax, libm sin/cos/.../pow with no hand-declared
  externs; `Math.round` keeps its JS half-up wrapper over
  `floor`, since Tok `round` is half-to-even). Constants
  LN2/LN10/LOG2E/LOG10E/SQRT1_2/SQRT2 are present. The full ES
  Math surface is present: hypot (variadic; 2-arg JIT intrinsic),
  log2/log10/log1p/expm1/cbrt and the hyperbolics
  sinh/cosh/tanh/asinh/acosh/atanh via libm (JIT intrinsics when
  the host shim knows the new libm ids, interpreter otherwise),
  and `Math.fround` exact in pure Tok (ties-to-even, f32
  subnormals, overflow to Infinity; no JIT intrinsic).
- **Register allocation:** hottest numeric locals live in xmm2–xmm7 when
  the compiled region makes no calls; with self-recursion only (no
  libm), xmm6/7 are preserved by the callee prologue/epilogue so the
  two hottest locals stay in registers across recursive calls (fib
  itself is call-bound and barely moves — honest). Superinstructions
  emit directly on register locals (`addsd xmmS, xmmI`, no movsd
  round-trips — the loop-carried chain is one addsd latency), the
  for-loop head shape (load/load/compare/branch) fuses to one comisd
  + conditional jump, dead operand-stack stores before a pop are
  dropped, jump targets are 16-byte aligned, and the deadline tick
  is chunked: rbx counts 1024 back-edges locally before touching
  the shared counter (function-entry ticks stay unchunked so pure
  recursion still decrements it per call). Measured: jitloop
  0.20 s → 0.093 s, top-level loop 0.048 s → 0.019 s — both now beat
  Node's wall clock. (A const-1.0 register for i++ measured *slower*:
  the movsd lengthens the loop-carried dependency chain; movabs+movq
  is effectively free. Not kept.)
- **OSR leaf inlining:** a call site with monomorphic callee feedback
  inlines a small numeric leaf callee (≤64 ops, numeric params,
  numeric upvalues, forward branches only, no calls/guards/libm)
  into the OSR loop. Entry guards (callee fid, env, upvalue tags)
  run before any side effect and the body has no bail sites, so an
  upvalue store can never be replayed by a deopt resume. Callee
  loads come from index elements, globals, or locals. Polymorphic
  call sites and ineligible callees stay interpreted (correct, just
  not inlined); function-mode inlining is deliberately not done (a
  later outer guard bail restarts the call and would replay stores).
  Measured: closures bench 0.42 s → 0.022 s, leaf-call loop
  0.62 s → 0.032 s.
- **Host shim:** Tok has no function pointers, so mmap/mprotect/indirect
  call/libm addresses go through `jit_shim.c`. Code is mapped RW, then
  sealed RX after emission (W^X, verified with strace). Pluto's Rust
  host provides the same four functions.

- **Batch native array callbacks:** when a map/filter/forEach/find/
  findIndex/some/every/reduce callback is JIT-compiled with numeric
  params (and numeric return where the value is stored) over a
  packed-double array, the builtin loop calls the native code directly
  per element — no frame setup or VM dispatch. The subset cannot
  mutate the array or throw, kind/length are revalidated per element
  with fallback to the general loop, guard bails restart that element
  interpreted, and the deadline is checked periodically.

Measured: top-level `sum` loop 10M 1.25 s interpreted → **0.019 s OSR**;
objects bench 0.69 s → **0.036 s**; `sum(50M)` function loop
**0.093 s**; `fib(28)` **0.016 s**; arrays bench (map/filter/reduce
over 100k ×20) 1.58 s → **0.24 s** (~1.5× Node wall); closures bench
(1M counter calls) 0.71 s → **0.022 s** via OSR leaf inlining.
Polymorphic property guards (up to 4 shapes) measure within ~10% of
monomorphic on a 2M-load micro (0.036 s vs 0.033 s); a 5th shape
bails/blacklists to the interpreter, still correct.

Next JIT steps (designed, not built): TypedArrays,
optimising tier (SSA IR, polymorphic/function-mode inlining),
OSR/JIT for allocation loops (the remaining gc-bench cost is
interpreted dispatch + allocation + string concat, not GC;
native allocation needs allocator/GC-rooting discipline in JIT
code — no safe subset yet, measured empty-object loop 0.15 s and
full gc shape 0.39 s vs Node 0.10 s wall), object stores in JIT
code, trace-opt/deopt diagnostics.

## Language subset

Supported: `var`/`let`/`const`, destructuring (incl. defaults, object/array
rest, computed keys, nested patterns, parameter and `catch` patterns, swap;
array patterns use the iterator protocol), Symbol + getters/setters +
property descriptors (see below),
Promise (see below),
functions/closures/arrows/default+rest params/`arguments`, classes with
`extends` (explicit `super()` in constructors, `super.method()` /
`super.prop` get/set with the receiver as `this`, static super;
instance/static methods and accessors, computed names, public and
private fields/methods/accessors incl. static private, static
blocks, `#x in obj`), template literals incl. tagged templates
(frozen cooked/raw arrays, `String.raw`), spread
(calls/arrays/objects), optional chaining
`a?.b` / `a?.b.c` (whole-chain short-circuit) and optional call
`a.f?.()` / `f?.()` (arguments unevaluated when short-circuited), `for`/`for-of`/`for-in`/`while`/`do-while`, `switch`, `try`/`catch`/
`finally`/`throw`, ternary, `===`/`==`, `instanceof`, `in`, `typeof`,
`delete`, compound and logical assignment (`||=`/`&&=`/`??=`),
`++`/`--` everywhere, labels with `break`/`continue label`,
direct/indirect `eval` and the `Function` constructor, TDZ for
`let`/`const`/class bindings.

Builtins: `console.log/error/warn`, `Math.*`, Array
push/pop/shift/unshift/slice/splice/join/indexOf/includes/map/filter/reduce/
reduceRight/forEach/find/findIndex/findLast/findLastIndex/some/every/sort/reverse/concat/fill/flat/flatMap/at/toSorted/toReversed/with/toSpliced/isArray/from,
String charAt/charCodeAt/codePointAt/fromCharCode/fromCodePoint/
indexOf/lastIndexOf/includes/startsWith/endsWith/slice/
substring/split/toUpperCase/toLowerCase/trim/trimStart/trimEnd/repeat/
replace/replaceAll/match/matchAll/search/padStart/padEnd/concat/at/
isWellFormed/toWellFormed, encodeURI/encodeURIComponent/decodeURI/
decodeURIComponent, RegExp (see below), BigInt (see below), Proxy +
Reflect (see below),
Object keys/values/entries/fromEntries/assign/create/freeze/seal/
preventExtensions/isFrozen/isSealed/isExtensible/defineProperty/
defineProperties/getOwnPropertyDescriptor(s)/getOwnPropertyNames/
getOwnPropertySymbols/hasOwn/getPrototypeOf/setPrototypeOf, JSON
parse/stringify, Function call/apply/bind,
Number/String/Boolean/Array/Object/Error + TypeError/RangeError/
ReferenceError/SyntaxError/EvalError/URIError (own prototypes chained
to Error.prototype; internal throws are `instanceof` the right class;
ES2022 `cause` option)/AggregateError/Symbol (for/keyFor),
parseInt/parseFloat/isNaN/isFinite, Number.isInteger/isSafeInteger,
queueMicrotask, Promise (constructor executor,
then/catch/finally, resolve/reject, all/race/allSettled/any, thenable
assimilation), Map/Set/WeakMap/WeakSet, Date (see below), Array
keys/values/entries iterators.

Also landed (parse-gaps stage, 2026-12-16):
`String.prototype.normalize` (Unicode 17.0.0 tables; full
code-point sweep identical to Node 24), WeakRef /
FinalizationRegistry (bookkeeping and validation spec-shaped;
targets are stored strongly, so `deref()` never returns
`undefined` from collection and cleanup callbacks never fire),
and `Array.fromAsync`. Not supported yet: Temporal and
decorators (absent in QuickJS too — clean SyntaxError /
`undefined`, Pluto stays on tok-js), and sloppy `with`
(clean SyntaxError so Pluto deopts that script to QuickJS).
TypedArrays/DataView and structuredClone live in JS preludes
(Pluto's and the CLI runtime's), not the engine. (Pluto probe
standings, parse-gaps
stage 2026-12-16: tok-js realm **14/16** vs QuickJS 14/16 on
`probe.rs` — only Temporal and decorators fail, in both
engines. Curated Test262-style subset **48/48** vs QuickJS
46/48; QuickJS fails the weakref and structuredClone rows.)

## Async functions, generators, async generators

All three share one mechanism: **heap-saved resumable frames**. The VM
already keeps locals and operand temporaries on an explicit stack with
an explicit handler stack, so `await`/`yield` copies the whole frame
(function, `this`, locals, operand temporaries, exception handlers,
resume PC) into a coroutine object and returns control to the caller;
resuming restores it and runs the VM again. Locals, upvalues/closures,
`this`, `arguments`, loops, destructuring state and try/catch/finally
therefore survive suspension by construction — no CPS or compiler
state-machine transform. A yield/await inside a destructuring default
or a class heritage/computed name suspends the enclosing coroutine
(the guard and the class body compile inline in that frame instead of
in a synthetic wrapper). The JIT never function-compiles an
async/generator function; a suspension-free numeric loop inside one
may still OSR.

Semantics pinned by differential tests against Node, including exact
microtask ordering: `await` is `PromiseResolve(x).then(resume, resumeThrow)`
so tick counts match for non-promises, fulfilled/rejected promises and
thenables; async parameter-default throws reject (generator and
async-generator ones throw synchronously at call time, body not run);
generator `return()` runs enclosing finallys/iterator closes in
nesting order (a yield in the finally suspends again, a second
`return()` abandons it), `throw()` into a delegate without a `throw`
method closes it and throws a TypeError; async-generator requests
queue, yielded and returned values are awaited, and a `return()`
value is awaited before the body resumes (its rejection is thrown
into the body). `for await` accepts async iterables and sync
iterables (AsyncFromSync: yielded promises are awaited), closes the
iterator on break/return/throw (quietly on throw, so the body error
wins; no `return` method means no extra microtask), and validates the
close result. Tags, prototypes (`%GeneratorPrototype%` /
`%AsyncGeneratorPrototype%` chains, `Symbol.iterator` /
`Symbol.asyncIterator` returning self), inspect forms and
incompatible-receiver/reentrancy errors follow Node.

Known gaps: live coroutines are capped at 1024 records (funded by shrinking the
string-bytes pool — the arena is tight); a deadline/memory interrupt
inside a coroutine finishes it and leaves an async function's promise
pending, matching the engine's interrupt philosophy; closing an
AsyncFromSync iterator does not await the sync `return()` result
value; binding-name validation for `await`/`yield` is not exhaustive
in every destructuring/catch position.

## ES modules

Syntax: named/default/namespace/side-effect imports (aliases and
string-literal names included), named declaration exports
(`var`/`let`/`const`/function/async function/generator/class,
destructuring declarations), export lists, default function/class/
expression, named/star/namespace re-exports, top-level `await` and
top-level `for await`, dynamic `import()`, and `import.meta.url`.
Modules are strict: top-level `this` is `undefined`, plain calls of
module-declared functions get `this === undefined`, assignment to an
undeclared name or to an import binding throws, `delete <identifier>`
and `with` are syntax errors, and failed property assignment/delete
(non-writable, getter-only, non-extensible) throws instead of failing
silently. Module declarations never become globals.

**Bindings are live, not snapshots.** A module compiles to an async
strict function; instantiation hoists its declarations and defines
namespace getters over the module locals, then suspends at a gate
opcode until the linker resumes it in depth-first evaluation order.
Named/default imports compile to a load through the dependency
namespace getter on every use — including from nested closures,
which capture the module's dependency table, never a copied value —
so `import { n, inc }` sees `inc()`'s writes. Re-exports forward
through the same getters. `export default <expression>` is the one
snapshot-shaped case, matching the spec: the expression is evaluated
once into a hidden binding (default-exported named functions/classes
stay live). Namespace objects have a null prototype,
`Symbol.toStringTag === "Module"`, sorted keys, are non-extensible
and sealed-but-not-frozen, and exclude ambiguous star exports (star
exports never re-export `default`).

Linking is a separate phase: the whole reachable graph is parsed and
validated before any module body runs, so a missing module or
missing/ambiguous export is a link error (kind 2, Node-shaped
message) with no side effects. Circular imports instantiate first
(hoisted exported functions are callable during a dependency's
evaluation) and evaluate depth-first; a dependency suspended on
top-level await holds its importers until it settles, and its
failure propagates without running importer bodies. Evaluated
modules are deduplicated by resolved specifier and never re-run;
errored modules replay their error. Dynamic `import()` returns a
promise for the same namespace object on repeat imports.

**Host contract: the engine never fetches.** The host hands it the
module graph, mirroring Pluto's `ModuleSources` prefetch. Pluto
wiring landed in final stage D: `TokJsRealm::install_module_loader`
takes the same `ModuleSources` the QuickJS loader serves from and
syncs it into the engine (define per source, alias per exact
top-level import-map entry) whenever its generation changes;
`eval_module`, `eval(Module)`, `eval(ClassicAwait)` and
loop-driven `start_module`/`poll_module` (TabRealm signatures)
run in-realm. Bytecode compile/eval stays an honest deopt to
QuickJS. Import-map scopes and trailing-slash prefix mappings
have no engine alias shape yet:

```tok
jsModuleDefine(spec, src) -> bool   // define/replace a not-yet-
                                    // instantiated module; false
                                    // if already instantiated
jsModuleAlias(spec, target) -> bool // import-map entry (bare
                                    // specifiers resolve only via
                                    // alias or exact definition)
jsModuleStart(entry) -> i64         // link+instantiate+start, no
                                    // microtask drain: 0 done,
                                    // 1 pending, -1 error
jsModulePoll(entry) -> i64          // same codes, for loop hosts
jsModuleEval(entry) -> bool         // start + drain to settlement;
                                    // kind 6 if still pending on
                                    // a host event (use start/poll)
jsEvalModule(spec, src) -> bool     // define + eval (Pluto's
                                    // eval_module shape)
jsModuleMissingSpecifier(buf) -> i64 // last missing resolved
                                    // specifier, for prefetch-retry
```

Resolution: an exact defined/aliased specifier wins; `./`/`../`
normalise against the referrer (URL or path); absolute-path
specifiers normalise against the referrer's scheme/authority;
absolute URLs pass through; bare specifiers are exact/alias only
(the host owns the import map, as in Pluto); `data:` is rejected.
`import.meta.url` is the resolved specifier exactly as the host
defined it. The CLI is just one host: it defines the entry file,
prefetches relative path literals recursively (static imports,
re-exports and dynamic `import()` alike), and retries on
`jsModuleMissingSpecifier`. A `.js` file using top-level
`import`/`export` syntax also runs as a module (more lenient than
Node without `type: module`).

Caps (arena-funded, like the coroutine cap): 256 modules per realm,
2048 entries in each of the dependency/import/export pools, 256
aliases. Known gaps: module-binding TDZ is approximated by the
lexical TDZ (reading an exported `let`/`const`/class before
its initializer runs throws ReferenceError in most paths;
circular-import corners may differ), `const` reassignment
is not generally enforced, import attributes are rejected as
unsupported, `import.meta` exposes only `url`, and strict-mode
early errors beyond the ones listed above are not exhaustive.

## Promise semantics

Reactions and thenable assimilation are microtask jobs with spec tick
counts (returning a promise/thenable from a handler, `finally`, and the
combinators all order exactly as in Node; the differential tests pin
this). `Promise.resolve(p) === p` for a promise `p`; resolving a promise
with itself rejects with a TypeError; executor throws reject; first
resolve/reject wins. Combinators accept any iterable the engine understands (arrays,
strings, Map/Set, iterators); the input is snapshotted before any
element is resolved, where Node interleaves iteration and resolving.
A non-iterable input rejects with a TypeError instead of throwing,
as in Node. `race([])` stays pending,
`any([])` rejects with an `AggregateError` (with `.errors`), and
`allSettled` yields `{status, value|reason}` objects.

**Unhandled rejections:** a promise rejected with no reaction ever
attached is reported at the end of the drain in which it is still
unhandled (attaching a handler in a later microtask of the same drain
counts as handled, as in Node). Reporting is one stderr line,
`UnhandledPromiseRejection: <Name>: <message>` (or the inspected reason
for non-Error reasons), plus a flag: `jsEval` returns `false` (so the
CLI exits 1, like Node's default), and a host draining via
`jsDrainJobs()` can query-and-clear the flag with
`jsHasUnhandledRejection()`. Each promise is reported at most once; a
handler attached after reporting does not un-report it (no
`rejectionHandled` event).

Known Promise gaps: no species constructor/subclassing (`then` always
returns a plain Promise, `class P extends Promise` does not produce
promises), statics don't validate `this`, inspecting a
promise rejected with an Error prints the error object rather than
Node's stack form, and live-object caps apply (a chain of ~10k pending
promises with closures fits comfortably under the 262k
live-object pool).
Strings have UTF-16 code-unit semantics over byte storage: text is
stored as UTF-8 (lone surrogates as 3-byte WTF-8, astral characters
as 4-byte UTF-8) and decoded on access, so `length`, indexing,
`charCodeAt`/`codePointAt`, `slice`/`substring`/`split("")` and
`for-of` (code points) match Node, including lone surrogates from
splitting a pair. Surrogate pairs are canonicalised to astral UTF-8
at construction (lexer `\uXXXX\uXXXX` and `\u{...}` escapes,
`String.fromCharCode`, JSON parse, concatenation, rope flattening),
so byte equality is JS string equality. Unit length is cached
(flat strings and ropes), ASCII strings keep byte-indexed fast
paths, and `strCmp` compares UTF-16 code units (astral sorts by
high surrogate, not UTF-8 byte order). Case conversion covers
ASCII + partial Latin-1/Greek/Cyrillic (including `ß`→`SS`), not
full Unicode case mapping. `delete` keeps the shape slot but marks
it deleted: the property is absent for `in`, enumeration, inspect and
JSON, and reads fall through to the prototype; re-assigning revives it. Top-level `let`/`const` are frame locals (correct JS scoping,
but they don't persist across `jsEval` calls — `var` and function
declarations do). Sort is stable insertion sort. String bytes in the pool
are not compacted; the pool is ~12.25 MiB (shrunk over time to fund
packed doubles, coroutines, modules, and BigInt/Proxy scratch).

## BigInt and Proxy

**BigInt** is a primitive tag whose payload is a canonical
sign+magnitude byte string (little-endian base-256 limbs, no
trailing zero limb), capped at 1024 magnitude bytes = 8192 bits
(~2466 decimal digits); exceeding the cap throws
`RangeError: Maximum BigInt size exceeded` (much smaller than
Node's limit). Literals (`123n`, `0x`/`0b`/`0o`, separators),
`BigInt()` conversion (integer Numbers, booleans, decimal/radix
strings; signed radix strings are a SyntaxError as in Node),
`+ - * / % **` (division truncates toward zero, remainder takes
the dividend's sign), bitwise `& | ^ << >> ~` on two's-complement
limbs, comparisons against BigInt/Number/String, unary `-`,
`++`/`--` and compound assignment, `toString(radix)`,
`BigInt.asIntN/asUintN`, `typeof`, `Object(1n)` wrapper with
`valueOf`/`toString`/`Symbol.toStringTag`. Mixing with Number in
arithmetic/bitwise throws TypeError, `+1n` and `1n >>> 1n` throw,
and `JSON.stringify` throws, all with Node's messages. Bitwise
operators also work on Numbers (ToInt32/ToUint32 semantics), which
the engine previously lacked entirely. No DataView/typed arrays,
so no `getBigInt64` etc. `asIntN/asUintN` bit-count conversion is
approximate for huge/non-safe-integer counts.

**Proxy** targets are a dedicated object kind holding target +
handler value ids and a revoked flag; the value tag follows the
target (array → `T_ARR`, function/builtin → `T_FN`), so
`Array.isArray`, `typeof` and callable checks behave. All 13 traps
are implemented: `get`, `set`, `has`, `deleteProperty`, `ownKeys`,
`getOwnPropertyDescriptor`, `defineProperty`, `getPrototypeOf`,
`setPrototypeOf`, `isExtensible`, `preventExtensions`, `apply`,
`construct`, plus `Proxy.revocable`. Traps are read through the
handler's own [[Get]] (a Proxy handler works), receivers are
threaded through `get`/`set` (including `Object.create(proxy)`
children and prototype-chain setters), and the common invariants
are checked with Node-shaped messages (read-only/non-configurable
get, has/delete falsish/truish, ownKeys duplicates/missing
non-configurable keys, descriptor configurability, extensibility
mismatch, construct non-object, revoked operations including
`Array.isArray`). Own-keys collection is centralised
(`collectOwn`, depth-stacked scratch) so `Object.keys`/spread/
rest/`assign`/for-in/JSON/descriptors all honour traps;
Array.prototype methods on a Proxy array run generically through
[[Get]]/[[Set]]/[[HasProperty]]/[[Delete]] (result arrays are
plain Arrays — `Symbol.species` is not consulted), and inspect
prints the target form (`<Revoked Proxy>` when revoked).
**Reflect** implements all 13 methods. Known approximations:
invariant checks are the basic set above (not every spec corner,
e.g. some ownKeys-on-non-extensible wording), `Reflect.construct`
newTarget prototype adjustment is approximate for builtins/classes,
`class X extends Proxy` throws as in Node (Proxy.prototype is
undefined) while extending a Proxy of a class works, and internal-
slot methods (Map/Set/Date/RegExp/Promise) on a Proxy throw
incompatible-receiver as in Node unless a trap returns a bound
function.

## RegExp

Literals and the `RegExp` constructor (string or RegExp argument;
`RegExp(r) === r`, `new RegExp(r)` copies), flags `g i m s u y d`
(`v` is rejected), `lastIndex` semantics for `g`/`y`, `source`/`flags`
and the boolean flag accessors, `exec` (result array with
`index`/`input`/`groups`, plus `indices` under `d`), `test`, and
String `match` (global and non-global), `matchAll` (clones the
regexp, requires `g`), `search`, `replace`/`replaceAll` (string and
function replacement ($$, $&, $`, $', $n, $nn, $<name>),
and `split` (captures in the result, limit honoured). Patterns:
literals, `.` (`s` flag), character classes with ranges/negation and
embedded \d\w\s sets, escapes \d\D\w\W\s\S \b\B, anchors
`^$` (`m` flag), greedy/lazy quantifiers `* + ? {n} {n,} {n,m}`,
capturing/non-capturing/named groups, alternation, backreferences
(\1, \k<name>, Annex B octal fallback), and lookahead/lookbehind
(`(?= (?! (?<= (?<!`, atomic, captures persist from positive
assertions). Capture clearing per quantifier iteration and
empty-iteration rules match Node. `class X extends RegExp` works via
the default derived constructor. Division-vs-regex lexing tracks
operand context with paren/brace stacks (control parens and block
braces allow a following regex; operand parens and object-literal
braces do not).

**Backtrack limit:** one search is capped at 2,000,000 matcher steps
(backtrack stack 16,384 entries, capture-snapshot pool 32,768 slots);
exceeding it throws a catchable
`RangeError: Regular expression backtrack limit exceeded` instead of
hanging — `((a+)+)$` on a 30-char non-match errors in ~50 ms where
Node/V8 would spin. Legitimate searches that need more steps than the
cap also throw rather than returning a wrong answer. Single-char
quantifiers compile to a counted-repeat instruction, so `/a+/` over
100k chars is linear; a first-char prefilter and a required-literal
check skip most non-candidate positions.

Gaps, honestly: matching is over UTF-8 bytes (not UTF-16 code
units) — match `index`/`indices`/replace offsets are converted to
code units, but a pattern can match part of a multibyte character
and captures then differ from Node. Case-insensitive matching folds
ASCII only (`/é/i` does not
match `É`), `\s` is ASCII whitespace (no NBSP/Unicode spaces), `.`
excludes \n/\r but not U+2028/U+2029, and the `u` flag enables
strict escape validation but not code-point matching or `\p{...}`
strict escape validation but not code-point matching or \p{...}
2,048 AST nodes, 4,096 instructions, 256 capture groups, 512 classes;
complex-atom quantifier replication is capped at 2,000 copies
(`(ab){5000}` is a SyntaxError, `a{100000}` is fine via counted
repeat). Invalid regex *literals* are rejected at lex time with a
Node-shaped message and return as a parse error from `jsEval`
(kind 2); `new RegExp(...)` throws a catchable SyntaxError with
V8-shaped messages. Replace collects all matches before invoking a
function replacement (Node interleaves), so a callback mutating
`lastIndex` does not affect the ongoing replace.

## Map / Set / iterators / Date

Map and Set are insertion-ordered with SameValueZero keys (NaN equals
NaN, -0 canonicalised to +0, object identity, `"1"` vs `1` distinct):
constructor from any iterable (Map entries must be entry objects),
`get`/`set`/`has`/`delete`/`clear`, live `size`, `forEach(cb, thisArg)`,
`keys()`/`values()`/`entries()` iterators, iterable in `for-of`,
spread, `Array.from` and the Promise combinators. Entries live as
[key, value] pairs in the element region with tombstones on delete, so
mutation during iteration matches Node: entries added mid-iteration
are visited, entries deleted before their turn are skipped,
delete+re-add moves to the end, `clear()` plus later adds are seen by
an in-flight iterator, and an exhausted iterator stays exhausted.
Lookup is an open-addressing hash index (epoch-invalidated,
lazily rebuilt per map; 50k-entry set loop 68 s linear ->
~0.15 s). WeakMap/WeakSet share the storage and validate keys
(objects and non-registered symbols, as in Node), but are not
actually weak: entries retain their keys until
deleted (no ephemeron GC). `class M extends Map` (and Set/Date)
works via the default derived constructor; explicit `super()` is
still unsupported.

## Symbol, iterators, accessors, descriptors

`Symbol(desc)`, `Symbol.for`/`keyFor`, `description`, and the
well-known symbols (`iterator`, `toStringTag`, `hasInstance`,
`toPrimitive`, plus `asyncIterator`/`species`/`match`/`matchAll`/
`replace`/`search`/`split`/`isConcatSpreadable`/`unscopables` as
values) work as in Node: `typeof` is `"symbol"`, implicit string/
number conversion throws the Node TypeErrors (`String(sym)` and
`sym.toString()` give `Symbol(desc)`), symbols are property keys
(own-key order: indices, strings, then symbols; `Object.keys`
excludes them, `getOwnPropertySymbols` includes them, spread/
assign/rest copy enumerable ones, JSON skips them, inspect shows
them after string keys) and Map/Set/WeakMap/WeakSet keys.
`Symbol.toPrimitive` is honoured by conversions, `Symbol.toStringTag`
by `Object.prototype.toString`, `Symbol.hasInstance` by `instanceof`.
The symbol pool is bump-allocated (16,384 symbols, never freed —
identity must stay stable for shape keys). The RegExp
`Symbol.match`/`replace`/`split`/`search` protocols are not
implemented; those well-knowns exist as values only.

The iterator protocol is proper: `for-of`, spread (array literal,
call args), array destructuring, `Array.from`, Map/Set constructors
and the Promise combinators all go through `Symbol.iterator`
(a plain `{next}` object is no longer accepted, matching Node),
with Node-shaped validation errors and `iterator.return()` close
on break/return/throw and partial destructuring (not on continue,
exhaustion, or a throwing `next()`; a body throw wins over a
throwing `return()`). Array/string/Map/Set iterators and iterator
objects themselves are iterable. String iteration is byte-wise,
consistent with the byte-string model.

Getters/setters work in object literals and classes (instance and
static, computed and symbol keys), with inheritance and receiver
`this` binding; class methods/accessors are non-enumerable.
`Object.defineProperty`/`defineProperties`/
`getOwnPropertyDescriptor(s)`/`getOwnPropertyNames`/
`getOwnPropertySymbols` implement data and accessor descriptors
with Node defaults and non-configurable redefinition rules;
attributes are honoured in assignment, `delete`, enumeration,
JSON, assign and spread. `freeze`/`seal`/`preventExtensions` and
the `is*` queries are real (including frozen-array mutator
TypeErrors). Descriptor attributes live in the hidden-class shape,
so redefining a property as an accessor (or changing attributes)
changes the object's shape and inline caches/JIT guards miss
rather than serving stale data. Known descriptor gaps: per-element
array-index attributes are not stored (defining an index accessor
throws; a non-writable/non-enumerable index definition applies
the value only), builtin-function own properties are approximated
(statics/well-knowns/name/length/prototype descriptors are
Node-shaped, but `defineProperty` on a builtin only updates the
statics table for builtin values), class `prototype` reports
writable (Node: false), and functions have no `arguments`/`caller`
own properties.

Date is UTC-correct with host local time from libc `localtime_r`
(incl. DST; a POSIX host function the embedder's libc provides, like
the existing libm externs) and `clock_gettime` for `Date.now()`.
`new Date()` / `(ms)` / `(isoString)` / `(y, m, d, h, mi, s, ms)`
local with 0–99 year mapping and overflow normalisation, `Date()`
string form, `Date.now/parse/UTC`, all local and UTC getters and
setters, `getTimezoneOffset`, `toISOString` (RangeError on invalid),
`toString`/`toDateString`/`toTimeString`, `toJSON`, `valueOf`.
Parsing is the ISO 8601 subset (`YYYY[-MM[-DD]]`, optional
`THH:mm[:ss[.fff]]`, `Z`/`±HH:mm`/`±HHmm` zones, signed 6-digit
years; date-only is UTC, zone-less date-time is local), plus a
fallback for the common non-ISO formats (RFC 2822, the
`Date.toString` form, `MM/DD/YYYY`, month names, AM/PM, GMT/US
zone abbreviations, `±HHMM` offsets). `toString`/`toTimeString`
append Node's parenthesised long zone name
(`... GMT-0700 (Mountain Standard Time)`) for common host zones,
`(GMT±HH:MM)` otherwise.
Local times inside a DST spring-forward gap resolve to the
pre-transition offset (Node shifts forward past the gap); fall-back
overlap matches Node. Invalid dates behave as in Node
(`Invalid Date`, NaN getters, `toJSON` null).

## Numbers (final bench, 2026-12-15, this sandbox)

Method: `python3 bench/run.py` — wall clock, median of 7 process
runs per bench, outputs verified identical vs Node v24.22.1.
Startup (empty `-e`, median of 15) is tok-js 4.82 ms vs Node
86.15 ms, which is most of Node's wall time on the small benches,
so both readings are reported: **wall** (what a user waits for a
short script) and **compute** (wall minus each engine's startup
median — approximate, and the honest V8 comparison).

| bench | tok-js wall | Node wall | wall ratio | compute ratio |
|---|---|---|---|---|
| arrays map/filter/reduce | 327.8 ms | 178.7 ms | 1.83x | 3.49x |
| closures 1M calls | 25.8 ms | 93.1 ms | **0.28x** | 3.02x |
| fib(28) recursive | 17.8 ms | 94.8 ms | **0.19x** | 1.50x |
| gc 500k objects | 404.5 ms | 99.1 ms | 4.08x | 30.9x |
| jitloop sum 50M | 97.3 ms | 165.2 ms | **0.59x** | 1.17x |
| loop sum 10M | 22.6 ms | 105.0 ms | **0.21x** | **0.94x** |
| objects 2M prop loads | 43.3 ms | 134.2 ms | **0.32x** | **0.80x** |
| strings concat/join | 180.2 ms | 100.3 ms | 1.80x | 12.4x |
| **geomean** | | | **0.64x** | **2.92x** |

Honest read: tok-js wins wall clock on short scripts because
startup is ~18x cheaper, and its JIT/OSR numeric and
shape-stable object code is at or near V8 compute on loop/objects
(0.94x/0.80x) and within ~1.2–3.5x on jitloop/fib/closures/
arrays. It is far behind V8 compute where the interpreter and
allocation dominate: gc/allocation loops (30.9x — V8 JIT-eliminates
most of the work; instrumented earlier, GC proper was ~31 ms of
the tok-js time, the rest interpreted dispatch + per-object
allocation) and strings (12.4x). Against the engine it would
replace in Pluto the picture is different — `tok_bench`
(Pluto, release, best of 5 after warmup, n=10M, results verified
equal): loop-sum **18.1 ms vs QuickJS 416.7 ms (23.1x)**, fib-iter
207.1 vs 401.1 (**1.94x**), poly 144.4 vs 345.4 (**2.39x**).
Wins are size (1.54 MB binary, 27,626 lines of Tok), startup,
embeddability, and a JIT QuickJS doesn't have; the remaining
compute gap vs V8 is allocation/string/interpreter work, not
numeric code.

## Tests

`tests/` holds differential tests run under both Node and tok-js, comparing
stdout and exit code exactly: basics/coercion/number formatting, functions/
closures/arrows/array methods, objects/classes/JSON/destructuring,
errors/try-finally, JIT shape guards/poly/bailouts, loop OSR, Math
intrinsics and NaN/-0 edges, destructuring rest/defaults/params/catch,
Promise ordering/combinators/finally, unhandled rejection (stdout +
exit code), Map/Set/WeakMap/WeakSet ordering/SameValueZero/mutation-
during-iteration/GC pressure, Date fixed-timestamp/ISO/local-
round-trip behaviour (timezone-independent, also run under several
TZ values), and RegExp literals/constructor/flags/lastIndex,
exec/match/matchAll/search/replace/split, division-vs-regex
disambiguation, syntax-error messages, subclassing and GC pressure.
All 36 pass — 24 classic differential files plus 12 multi-file module
fixtures under `tests/modules/*/main.mjs` (basic/live bindings,
re-exports, circular, top-level await, strict, missing export/module
link errors, evaluation throw, dynamic import, ambiguous star
exports, evaluation order, declaration forms), each run under Node
and tok-js by the same runner (the 20th classic file is async/await + async generators + for-await
with exact microtask ordering, the 21st is generators/yield*/
delegation/return-throw injection; the 18th is Symbol/iterators, the 19th is
accessors/descriptors/freeze; the 17th is JIT deepening: register allocation across
self-calls, compare-branch fusion, imul/clz32/pow-int edges,
polymorphic guards to 5 shapes, OSR leaf inlining with callee
swap/upvalue-type-change bails, Math overwrite/delete; the 14th is elements kinds: holes vs undefined,
transitions, methods on each kind, mutation during iteration,
prototype pollution, GC pressure; the 23rd is BigInt + Proxy/Reflect,
the 24th is UTF-16 strings, the 25th is super/optional-call/error
constructors/newer builtins; the 16th is GC stress: deep
graphs, cycles, closure/Map/Set/Promise/RegExp roots, literal-shape
and add-property-site correctness, and survival across >255
collections/epoch wrap under region pressure), plus `tests/host.tok` (host ABI: parse-error returns,
completion, drain, deadline in interpreter/JIT/OSR, memory limit,
and the module host contract: define/alias/eval, live bindings,
dedup, missing export/module + prefetch-retry, start/poll
top-level await, pending-on-host-event kind 6, evaluation-throw
replay, circular imports, module deadline; classic-await
semantics and arena stability across evals).
Benchmarks verify identical output vs Node.

## Final standings (parse-gaps stage, 2026-12-16, local only — not pushed)

What tok-js is now: a complete-enough JavaScript engine + baseline
x86-64 JIT in one 33,173-line Tok file, ~5 ms
startup, embeddable behind Pluto's `JsEngine` trait
(`TokJsRealm`, feature `tok-js`, off by default; QuickJS remains
Pluto's default and deopt path). Surface: lexer/Pratt parser,
bytecode VM with hidden classes + inline caches + elements kinds,
rope/UTF-16 strings, mark-sweep GC in a 288 MiB arena, closures
with escape analysis, classes/`super`/accessors/descriptors,
Promise/async/generators/async-generators, ES modules (live
bindings, TLA, dynamic import, import.meta.url) wired into the
realm from Pluto's `ModuleSources`, classic-await, Map/Set/
WeakMap/WeakSet, Date, RegExp, Symbol, BigInt, Proxy/Reflect,
JSON, private fields, logical assignment, tagged templates,
labels, eval/Function, TDZ, String.normalize, WeakRef/
FinalizationRegistry, Array.fromAsync, and the full DOM
binding families in Pluto over a host bridge + JS prelude.
Proof: differential vs Node 38/38, host ABI 142 checks
all-pass, Pluto probe **14/16** vs QuickJS 14/16, curated
Test262-style subset **48/48** vs QuickJS 46/48,
bench table above (wall geomean 0.64x vs Node, compute 2.92x;
vs QuickJS 1.9–23x on tok_bench shapes).

Honest remaining gaps, and why they remain:

- **Engine surface:** Temporal and decorators (absent in
  QuickJS too), sloppy `with` (clean SyntaxError, Pluto
  deopts to QuickJS), AsyncFunction/GeneratorFunction
  constructors. TypedArrays/DataView and structuredClone are
  Pluto-prelude surface, not engine surface. Documented
  divergences: sloppy direct-eval `var`/function declarations
  leak to the global object instead of the caller's variable
  environment; WeakRef/FinalizationRegistry targets are
  stored strongly (no collection, no cleanup callbacks);
  tagged-template strings arrays are content-cached, so
  distinct sites with identical content share one array;
  `await`/`yield`/`super`/`new.target` inside eval are clean
  SyntaxErrors; TDZ error messages do not name the binding;
  Function `length` counts default/rest parameters.
- **Arena caps (the hard ceiling):** everything lives in Tok's
  288 MiB arena (`tokc --arena-mib 288`, host-set budget);
  static pools ~247 MiB leave ~9 MiB scratch headroom
  (mark/reset-disciplined), live caps are real (262k objects,
  1.31M values, 2M prop/element slots, 4M packed doubles,
  262k strings, 24 MiB string bytes, 131k envs, 1024 modules,
  16384 coroutines, 16384 functions, 393216 bytecode ops,
  131072 shapes, 65536 symbols). Compile-time cap exhaustion
  is a structured parse error (`(tok-js pool cap)` marker,
  realm survives, host can deopt); live-set exhaustion after
  pressure GC is a catchable RangeError with the same marker
  (uncaught in a page script, Pluto deopts the tab to
  QuickJS); shape/string-length/JIT-recursion caps are clean
  RangeErrors. Allocating inside a catch block while pools
  are still full re-throws OOM (free first). Source lexes over the host slice (only interned
  strings copy into the byte pool), host callbacks dispatch by
  GC-rooted handle (`jsHostResolve`/`jsHostInvoke`, no eval
  snippets), and `jsReset` gives a fresh realm in-process, so
  navigations do not accumulate pools.
- **Semantics approximations:** module TDZ corners, `const`
  reassignment not generally enforced, import attributes
  rejected, `import.meta` url only, import-map scopes/prefix
  mappings unhonoured in the realm, RegExp over UTF-8 bytes
  with code-point atoms/classes and spec ignoreCase
  Canonicalize, Promise species/statics
  validation, Map/Set linear lookup, sort insertion sort,
  deadline not checked inside long builtin loops (regex/sort).
- **Pluto side:** DOM binding families, production wiring,
  realm reset, pool/GC discipline, startup snapshot and
  whole-tab deopt to QuickJS have landed locally in Pluto
  (see its `TOK-JS-EMBEDDING.md`); QuickJS is still the
  default. Remaining flip blockers are ranked there
  (live-set caps, worker/service-worker realms, WPT A/B).

Push order reminder: tok-lang is already pushed; **tok-js first,
then Pluto, each only on the maintainer's word**. Nothing in this stage is
pushed.

## Licence

GPL-3.0-or-later (see LICENSE). Dependencies keep their own licences.
