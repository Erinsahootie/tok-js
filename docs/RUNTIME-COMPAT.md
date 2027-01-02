# Runtime compat audit — WinterTC / Node / Deno / Bun / React

the maintainer 2026-12-18 addendum to the Top-50 Web API rounds (R1–R5 done
local, see `WEB-API-TOP50.md`): throw in Node, Deno, React, Bun,
WinterTC. Audit + rounds plan below; RT1 (CLI host layer +
WinterTC core) was implemented local 2026-12-18 — see its
rounds-plan entry for status. RT2 (Pluto WinterTC tail)
was implemented local 2026-12-18 — see its rounds-plan
entry. RT3 (WebAssembly, both paths) was implemented
local 2026-12-18 — see its rounds-plan entry. Nothing
pushed.

Two paths audited separately, because they are very different
animals today:

- **tok-js CLI** — `~/workspace/tok-js`, `./tok-js.elf`
  (`cli.tok` is a 3-line wrapper over `js.tok`, 33,810 lines;
  `jit_shim.c` is the C host shim). Bare engine, no prelude.
- **Pluto tok-js path** — `crates/pluto-js/tok/dom_prelude.js`
  (18,085 lines) + shared family files in
  `crates/pluto-js/src/bindings/*.js` + Rust host ops
  (`tok_host.rs`). This is where R1–R5 landed.

Status words: **full** = present and behaviour-probed (Pluto:
differential-proven vs QuickJS in R1–R5 unless noted);
**partial** = present, gaps noted; **stub** = present but
throws/no-ops; **missing** = `typeof x === "undefined"` when probed.

## Method / evidence

Probed by running scripts, not just grep:

- CLI: probe scripts run under `./tok-js.elf`, and the same probe
  under Node and Bun for a control reading.
- Pluto: a temporary `cargo run -p pluto-js --features tok-js
  --example` probe evaluating the same name list inside a
  `TokJsRealm` (prelude installed), deleted after the run; Pluto
  tree left untouched. Behaviour rows below marked R1–R5 are from
  the differential suites recorded in `WEB-API-TOP50.md`.
- Tok tools dogfooded: `tokindex ~/workspace/tok-js stats`
  (53 files, 39,037 lines, 1,218 symbols) and
  `tokindex … def tokJsMain` (`js.tok:33773`).

## Sandbox runtimes (2026-12-18)

| Runtime | Present | Version | Path |
|---|---|---|---|
| Node | yes | v24.22.1 (npm 10.9.4) | `/usr/bin/node` |
| Bun | yes | 1.4.4 | `/opt/hatch-image/bin/bun` |
| Deno | yes (RT5) | 2.9.9 | `~/.deno/bin/deno` (installed RT5, local, no sudo) |

Node, Bun and (since RT5) Deno are available as differential
oracles. At audit time Deno was absent; RT5 installed it
trivially/locally via the official install script into
`~/.deno`, so Deno comparisons are real differentials, not
spec-shaped guesses. `cargo` exists at `~/.cargo/bin/cargo` but is not on PATH
in a plain shell; Pluto probes need
`PATH="$HOME/.cargo/bin:$PATH"`.

Control readings from the same probe script: Node 24 and Bun
1.4.4 both expose essentially the whole WinterTC list below
(Node lacks `ErrorEvent`, `PromiseRejectionEvent`, `reportError`,
`self`, `onerror`/`onunhandledrejection`/`onrejectionhandled` as
globals — it fires those on `process` instead, which ECMA-429
Clause 6 explicitly allows; Bun lacks only
`PromiseRejectionEvent` and the two rejection handler props).
Node `navigator.userAgent` is `Node.js/24`, Bun's is `Bun/1.4.4`.

## WinterTC / ECMA-429 — the list

WinterCG (W3C Community Group) wound down in Jan 2025; the work
moved to Ecma TC55 ("WinterTC") and the Minimum Common Web
Platform API was adopted as **ECMA-429, 1st edition, December
2025** (2025 snapshot, yearly cadence intended). Sources:

- ECMA-429 PDF (normative list, Clause 5):
  https://ecma-international.org/wp-content/uploads/ECMA-429_1st_edition_december_2025.pdf
- Editor's draft: https://min-common-api.proposal.wintertc.org/
  (URL as printed in ECMA-429 itself)
- Cloudflare summary of the original WinterCG list:
  https://blog.cloudflare.com/standards-compliant-workers-api

Clause 5.1 common interfaces (43, plus 10 `WebAssembly.*`):

- DOM: `AbortController`, `AbortSignal`, `Event`, `EventTarget`
- HTML: `CustomEvent`, `ErrorEvent`, `MessageChannel`,
  `MessageEvent`, `MessagePort`, `PromiseRejectionEvent`
- Web IDL: `DOMException`
- Fetch: `Headers`, `Request`, `Response`
- XHR: `FormData`
- File: `Blob`, `File`
- Compression: `CompressionStream`, `DecompressionStream`
- Streams: `ByteLengthQueuingStrategy`,
  `CountQueuingStrategy`, `ReadableByteStreamController`,
  `ReadableStream`, `ReadableStreamBYOBReader`,
  `ReadableStreamBYOBRequest`, `ReadableStreamDefaultController`,
  `ReadableStreamDefaultReader`, `TransformStream`,
  `TransformStreamDefaultController`, `WritableStream`,
  `WritableStreamDefaultController`, `WritableStreamDefaultWriter`
- Encoding: `TextDecoder`, `TextDecoderStream`, `TextEncoder`,
  `TextEncoderStream`
- URL: `URL`, `URLSearchParams`; URL Pattern: `URLPattern`
- Web Crypto: `Crypto`, `CryptoKey`, `SubtleCrypto`
- High Resolution Time: `Performance`
- WebAssembly JS API: `WebAssembly.Global`, `.Instance`,
  `.Memory`, `.Module`, `.Table`, `.Tag`, `.Exception`,
  `.CompileError`, `.LinkError`, `.RuntimeError`

Clause 5.2 common methods/properties (25): `globalThis`,
`atob`, `btoa`, `clearTimeout`, `clearInterval`,
`navigator.userAgent`, `onerror`, `onunhandledrejection`,
`onrejectionhandled`, `queueMicrotask`, `reportError`, `self`,
`setTimeout`, `setInterval`, `structuredClone`, `fetch`,
`console`, `crypto`, `performance`, `WebAssembly.compile`,
`.compileStreaming`, `.instantiate`, `.instantiateStreaming`,
`.JSTag`, `.validate`.

Notes: Web Workers are **not** required (Clause 5.3, conditional
only); DOM/`window`/`document` are not required; `WebSocket` is
**not** in the 2025 snapshot. Clause 7 wants
`navigator.userAgent` to identify the runtime as a single
product token (e.g. `MyRuntime`).

## WinterTC audit — both paths

Headline: **Pluto path is most of the way there; the CLI is
essentially at zero.** The CLI is a bare ECMAScript engine: of
the 43 interfaces it has none, and of the 25 globals it has
`globalThis`, `queueMicrotask`, and a 5-method `console`.
Everything WinterTC in Pluto lives in the JS prelude/families +
Rust host, none of it in `js.tok` — including typed arrays:
`Uint8Array`/`ArrayBuffer`/`DataView` are `undefined` in the
CLI and only exist via Pluto's prelude (README says this
plainly: "TypedArrays/DataView and structuredClone live in
Pluto's JS prelude, not the engine"). Any CLI WinterTC work is
therefore a prelude/host-layer project, not engine tweaks.

| WinterTC API | tok-js CLI | Pluto tok-js | Gap / note |
|---|---|---|---|
| AbortController / AbortSignal | missing | full (R1; `timeout`/`any` probed present) | |
| Event / EventTarget / CustomEvent | missing | full (R3) | |
| ErrorEvent | missing | full (probed: constructable, type/message) | Node lacks this too |
| MessageChannel / MessagePort / MessageEvent | missing | full (R5; probed port instanceof) | BroadcastChannel same-realm only (R5 note) |
| PromiseRejectionEvent | missing | full (RT2) | proto accessors over brand slot; firing wired both engines (below) |
| DOMException | missing | full (RT2) | `instanceof Error` true, QuotaExceededError/22 + legacy constants completed, own keys clean; proto `toString` own (tok-js Error toString gap) |
| Headers / Request / Response / fetch | missing | full (R1; `getSetCookie` probed) | guard/forbidden-header modes unmodelled; `fetch(blob:)` unread |
| FormData / Blob / File | missing | full (R1; Blob `stream`/`arrayBuffer` probed) | multipart parse text-based (binary lossy) |
| CompressionStream / DecompressionStream | missing | full-ish (RT2) | pure-JS codec in wintertc_family.js: full inflate, fixed-Huffman LZ77 deflate, gzip/zlib/raw, buffered whole-stream; cross-validated vs Node zlib both directions |
| ReadableStream / WritableStream / TransformStream + default controllers/reader/writer + queuing strategies | missing | full (R1) | |
| ReadableByteStreamController / ReadableStreamBYOBReader / ReadableStreamBYOBRequest | missing | partial (RT2) | real BYOB for JS `{type:"bytes"}` streams (read/respond/respondWithNewView/default reader); host streams (fetch/Response/Blob) still TypeError on `getReader({mode:"byob"})` |
| TextEncoder / TextDecoder (+Stream variants) | missing | full (R1) | |
| URL / URLSearchParams | missing | full (R1; probed) | |
| URLPattern | missing | full-ish (RT2) | common-subset grammar ported from RT1, Node-pinned edges; no IDNA, nested-group prefix/suffix partial |
| Crypto / CryptoKey / SubtleCrypto / crypto | missing | full-ish (R1) | probed `crypto.subtle`, `getRandomValues`, `randomUUID`; wrapKey/unwrapKey + AES-CTR gaps (R1) |
| Performance / performance | missing | full (R4; `performance.now()` number probed) | resource entries fetch/XHR only |
| WebAssembly.* (10 interfaces + 6 globals) | full-ish (RT3) | full-ish (RT3) | JS parser+validator+interpreter family in both engines + CLI; SIMD/threads/GC/memory64 honest CompileError (RT3 partials) |
| atob / btoa | missing | full (R1; round-trip probed) | |
| setTimeout / clearTimeout / setInterval / clearInterval | missing | full | CLI has no timers and no event loop at all (below) |
| queueMicrotask | **full** | full | only WinterTC function the CLI engine itself provides |
| structuredClone | missing | full (probed nested clone) | CLI: prelude-only surface, absent |
| reportError | missing | full (RT2) | dispatch ErrorEvent + page onerror 5-arg, cancel suppresses console.error; differential-proven |
| self | missing | full (`self === globalThis` probed) | |
| onerror | missing | full-ish (RT2) | handler-registry accessor; reportError + host script-error reporting invoke it (tok loop callbacks wired RT2; tok top-level script throw still does not); manual ErrorEvent dispatch does not |
| onunhandledrejection / onrejectionhandled | missing | full (RT2) | props + addEventListener firing both engines, preventDefault suppresses host report, late-attach rejectionhandled; QuickJS tracker defer+cancel normalises to spec outcome |
| navigator.userAgent | missing (no `navigator`) | full | probed `Pluto/0.10.46` — Clause 7-shaped already |
| console | partial | full (R5, 22 methods) | CLI: only `log/info/debug/warn/error` (probed keys); no assert/count/time/dir/table/group/trace |
| globalThis | full | full | |

Score, counting presence only: Pluto 43/43 interfaces +
19/25 globals after RT2 (missing only WebAssembly×16
names); pre-RT2 it was 37/43 + 17/25. After RT3 Pluto
is 43/43 + 25/25 and the CLI is 43/43 + 25/25 (the
WebAssembly 10 interfaces are additional to the 43:
53/53 interface names on both paths). CLI was 0/43 +
3/25 (one partial) pre-RT1; RT1 CLI score is in its
rounds-plan entry.

Extra CLI findings from probing:

- No timers, no `fetch`, no event loop: a CLI script runs,
  microtasks drain, process exits. `async`/`await` + Promise
  work (probed); anything timer/IO-shaped cannot.
- `__tokHost` bridge function is **exposed as a CLI global**
  (Pluto's prelude captures and deletes it; the CLI installs no
  prelude, and `jit_shim.c`'s `pluto_host_call` returns -1 for
  every op). Harmless today, but it is host surface leaking
  into user scripts — a CLI prelude round should delete it.
- Exit codes are sane: throw → 1 with `Uncaught …` on stderr,
  unhandled rejection → 1, missing file → 1, no args → usage +
  exit 2. No stdin mode (`-` is treated as a filename), extra
  argv after the script is silently ignored (no `process.argv`
  to read it from anyway).
- ESM works: relative imports, dynamic `import()`,
  `import.meta` present — but `import.meta.url` is a bare path
  (`/tmp/…/main.mjs`), not a `file://` URL as in Node.
- No JSX, no TypeScript syntax (both clean SyntaxErrors probed).

## Node surface audit (tok-js CLI)

All missing. Probed: `process`, `Buffer`, `require`, `module`,
`exports`, `__dirname`, `__filename`, `setImmediate` all
`undefined`; `import fs from "node:fs"` →
`Error: Cannot find module 'node:fs'`; bare specifier
`import React from "react"` → same error (no `node_modules`
resolution); a `.cjs` file calling `require("fs")` →
`ReferenceError: require is not defined`. Pluto path also has
none of these (probed `process`/`Buffer`/`require` undefined) —
correct for a browser realm; Node compat belongs in the CLI
only, never in page scope.

| Node surface | CLI today | What it needs |
|---|---|---|
| `process` (argv/env/cwd/exit/stdout/stderr/platform/versions/nextTick) | missing | host shim data (argv is currently discarded by the CLI) + stdio writes |
| `Buffer` | missing | typed arrays first (prelude), then Buffer over Uint8Array: from/toString encodings, concat, alloc |
| `fs` / `node:fs` (+promises) | missing | host ops in shim (open/read/write/stat/readdir…); sync + async shapes |
| `path` | missing | pure JS, easy once modules exist |
| `os` | missing | host shim (platform/arch/homedir/tmpdir/cpus) |
| timers (`setTimeout` etc + `setImmediate`) | missing | event loop in CLI host — the foundational piece; also unblocks WinterTC timers |
| `events` / EventEmitter | missing | pure JS |
| `stream` (Readable/Writable/Transform, pipe) | missing | pure JS over EventEmitter + WinterTC streams interop (`stream/web`) |
| CommonJS `require`/`module`/`exports`/`__dirname`/`__filename` | missing | loader in CLI: resolve relative + `node_modules`, wrap, cache; `.cjs`/`.js` handling |
| `node:` specifiers | missing (clean error) | builtin registry keyed by specifier, shared with CJS require |
| bare specifiers / `node_modules` / package.json `exports` | missing (clean error) | resolution algorithm; WinterTC runtime-keys conditions (`node`/`deno`/`bun`…) are the modern wrinkle |
| `util` (inspect/format/promisify/types) | missing | inspect ≈ console formatter already in Pluto family; promisify pure JS |
| `crypto` (Node) | missing | distinct from WebCrypto; hash/HMAC/randomBytes over host ops |
| `http`/`net`/`child_process`/`worker_threads` | missing | real host networking/process work — late rounds, if ever |

## Deno audit

At audit time Deno was not installed in the sandbox, so no
oracle probing; surface from Deno docs (https://docs.deno.com/api/deno/all_symbols
— `Deno` is "the global namespace where Deno specific,
non-standard APIs are located": `Deno.args`, `Deno.env`,
`Deno.readTextFile`, `Deno.serve`, `Deno.Command`,
`Deno.permissions`, `Deno.version`, …). Deno 2 also runs Node
code via `node:` specifiers and npm packages via `npm:`
specifiers / `node_modules`.

tok-js CLI + Pluto: `Deno` global missing in both at audit
time (probed). RT5 landed the thin `Deno` namespace over the
Node/WinterTC layer in the CLI only (Pluto probed clean, see
RT5 entry). The permission decision, made deliberately: this
is a local runtime with full OS powers and no sandbox, so
`Deno.permissions` reports `granted` with that documented
bound — revoking cannot drop powers the process already has.
That is a stated bound, not a faked permission model.
`npm:`/`jsr:`/`https:` import specifiers remain unimplemented.

## Bun audit

Bun 1.4.4 is in the sandbox and probed: full WinterTC-ish
surface plus `Bun` global (`Bun.version`, `Bun.file`,
`Bun.serve`, `Bun.spawn` all present), `process`/`Buffer`,
`self === globalThis`, `reportError`, `Worker`, WebSocket.
Bun also runs Node APIs and bundles (its transpiler/bundler is
relevant to the React options below).

tok-js CLI + Pluto: `Bun` global missing in both at audit
time (probed). RT5 landed the thin `Bun` namespace over host
ops in the CLI only (Pluto probed clean, see RT5 entry).
Bun-the-oracle remains the differential reference.

## React audit

Availability: **react 19.2.5 + react-dom 19.2.5 + scheduler
0.27.0 are already on disk** in
`~/workspace/ts-spaces/on-box-proofs-tracker/node_modules/`
(that artifact's deps — read-only borrowing for probes; not a
tok-js dependency). No react anywhere in the Pluto tree. npm
cache is tiny (524K), so no useful cached tarballs. Network:
CDN fetch works from the sandbox (`curl -I
https://unpkg.com/react@19.2.5/index.js` → 200).

Shape of modern React, which decides the options:

- React 19 **removed UMD builds** ("Starting with React 19,
  React will no longer produce UMD builds… we recommend using
  an ESM-based CDN such as esm.sh" —
  https://react.dev/blog/2024/04/25/react-19-upgrade-guide).
  The local 19.2.5 package confirms it: no `umd/` dir, entry
  is CJS (`index.js` switches on `process.env.NODE_ENV` and
  `require('./cjs/react.production.js')`).
- Probed in tok-js CLI: running react's `index.js` dies
  immediately with `ReferenceError: process is not defined`.
  But with a 3-line shim (`process.env.NODE_ENV`, `module`,
  `exports`) prepended to `cjs/react.production.js` (17K),
  **React core runs in the bare CLI today**: `React.version`
  19.2.5, `createElement`/`useState` present, element object
  serialises correctly. The engine is not the blocker; the
  module/host surface is.
- react-dom is the heavier lift: `react-dom-client.production.js`
  is 524K, `require`s `react`, `react-dom`, and `scheduler`;
  scheduler uses `MessageChannel` + `setTimeout` (both present
  in Pluto, both missing in CLI). Rendering also needs a real
  DOM — Pluto path only; CLI could at best do
  `react-dom/server` string rendering.
- JSX is not parseable by tok-js (probed SyntaxError), so React
  code needs either `createElement`/`jsx-runtime` calls or a
  transform step outside the engine (Bun's transpiler is on
  hand; a Tok-native JSX transform is its own project).

Options, ranked:

1. **Vendored production CJS + tiny shim (recommended proof).**
   Copy `react.production.js` (+ scheduler + react-dom-client
   for Pluto) into a test fixture with MIT license headers
   intact, shim `process.env`/`module`/`exports`/`require`
   mapping the three known specifiers. Offline, CSP-clean
   (same-origin/local file), version-pinned. Proves engine +
   DOM + scheduler under tok-js. This is a compat *test*, not
   shipping React inside Pluto.
2. **ESM CDN (esm.sh) in Pluto.** What React's own guide
   suggests, and the sandbox can reach CDNs. But: page CSP
   (`script-src`/`connect-src`) can block it — Pluto enforces
   CSP (strict-dynamic already bit Bing on the tok-js path) —
   it fails offline, and it tests the network + CSP path as
   much as React. Good as a real-world page test, bad as the
   controlled proof.
3. **React 18 UMD vendored.** Last UMD line
   (`react.production.min.js` + `react-dom.production.min.js`
   script tags, global `React`/`ReactDOM`). Zero module work,
   but proves an old React and teaches nothing about the CJS/
   ESM surface everything else needs.
4. **Bundle with Bun** (`bun build` a small app importing
   react/react-dom into one file, run that). Realistic
   user workflow, exercises bundled-code shapes; but then
   failures could be bundler-shape, not engine. Second proof,
   after option 1.

## Biggest gaps, ranked

1. **CLI has no host layer at all** — no timers/event loop, no
   typed arrays, no WinterTC, no Node surface. One
   architectural decision (shared JS prelude + host ops, like
   Pluto's families) unblocks WinterTC + Node + Deno/Bun shims
   + React together. Everything else is downstream of this.
2. ~~**WebAssembly missing in both paths**~~ — done RT3
   local 2026-12-18 (below): JS interpreter family in
   both engines + CLI. Remaining WebAssembly gaps are
   the RT3 partials (SIMD/threads/GC/memory64/JSPI).
3. ~~**Pluto WinterTC tail**~~ — done RT2 local
   2026-12-18 (below). Remaining Pluto WinterTC hole is
   WebAssembly only.
4. **Module resolution**: relative ESM only; no `node:`, no
   bare specifiers, no CJS, `import.meta.url` not a URL. This
   is what actually blocks npm-shaped code (React included).
5. ~~**Deno oracle absent**~~ — installed RT5 (2.9.9,
   `~/.deno/bin/deno`); Deno differentials are real.

## Rounds plan (proposal, the maintainer sequence to confirm)

- **RT1 CLI host layer + WinterTC core. DONE local
  2026-12-18 (unpushed).** Design as built: CLI-only host
  layer — `runtime/prelude.js` (~5.2k lines, embedded into
  `jit_shim.c` by `scripts/gen_runtime_prelude.py`) installed
  by `cli.tok` before user code; host ops 9000–9099 over the
  existing `__tokHost` bridge (clock/sleep/getrandom/fetch
  via libcurl worker threads/compression via zlib/info),
  captured in the prelude closure with the global deleted.
  Event loop: `cli.tok` calls `__tokLoopStep` (handle-captured
  pre-user-code) once per macrotask, engine drains microtasks
  between tasks; module top-level await polls between steps.
  Only engine change: rejection-event hook in `js.tok`
  (`__tokFireUnhandledRejection`/`__tokFireRejectionHandled`,
  inert without prelude globals — Pluto gates unchanged:
  pluto-js lib feature-on 456/0/2, tok_production 1/1).
  CLI score now 43/43 WinterTC interfaces present (BYOB trio
  present-but-TypeError) + all 25 globals except the 6
  WebAssembly ones; `navigator.userAgent` is `tok-js/0.8.0`.
  Differential: `tests/runtime/run.py` — 20 scripts identical
  stdout+exit under tok-js/Node v24.22.1/Bun 1.4.4 (fetch
  against a harness localhost server) + 7 tok-only scripts
  (rejection events, self/reportError, table, honest stubs,
  exit codes); ALL PASS (27). Engine gate `tests/run.py`
  ALL PASS. Startup cost: ~65 ms empty `-e` (prelude parse),
  up from ~5 ms bare. Partials: WebAssembly absent (RT3);
  BYOB TypeError; SubtleCrypto digest-only (rest
  NotSupportedError); fetch/compression bodies buffered
  whole; URLPattern common-subset grammar; no IDNA;
  console.trace without stack; timer ids are numbers
  (WinterTC) not Node/Bun objects; script-level throw exits
  before timers even with `onerror` (task throws do fire it);
  rejectionhandled fires synchronously on late attach.
  Engine quirks found (pre-existing, not RT1): `instanceof`
  on a Proxy matches every constructor; `typeof` a global
  accessor returning null says "function"; spreading a Set
  cloned inside a plain object traps (structuredClone test
  uses forEach); Object.is/Array.of/Math.fround/Math.log2
  missing (log2/log10 polyfilled, Object.is locked by engine
  so internal sameValue only).
- **RT2 Pluto WinterTC tail. DONE local 2026-12-18
  (unpushed).** One shared family
  `crates/pluto-js/src/bindings/wintertc_family.js`
  (~2.0k lines) run verbatim in both engines (QuickJS via
  api178.rs after worker_canvas, every realm; tok-js
  prelude part 17 via build.rs/tokjs.tok.in; tok worker
  overlay re-applies handler props via
  `__plutoWintertcApply`). Pluto score now 43/43 WinterTC
  interfaces + 19/25 globals (WebAssembly only missing).
  Per item: URLPattern ported from RT1 + Node-pinned
  (empty pathname, base resolution ctor-only, joint
  stripping, duplicate/empty group + unbalanced
  TypeErrors, separator-folding `:name?`/`:name*`);
  Compression/DecompressionStream pure-JS codec (full
  RFC1951 inflate incl. dynamic Huffman, fixed-Huffman
  LZ77 deflate, gzip/zlib/raw wrappers, CRC/Adler
  verified, buffered whole-stream, not TransformStream
  subclasses; cross-validated vs Node zlib both
  directions, ratio within ~5% on text); BYOB trio real
  for JS `{type:"bytes"}` streams (ctor wrap +
  getReader/cancel/locked proto patch, read/respond/
  respondWithNewView, default reader, autoAllocate),
  host streams honest TypeError; rejection handler props
  + PromiseRejectionEvent proto accessors, firing via
  tok engine hooks (`__tokFire*`) and QuickJS host
  tracker (`__plutoFireRejection`: macrotask defer +
  cancel-on-late-attach so same-task/microtask handler
  attach fires neither event, preventDefault suppresses
  the sink report, rejectionhandled on late attach);
  DOMException wrapped (Error chain, QuotaExceededError
  22 + legacy constants, clean own keys, subclass-safe);
  reportError/onerror semantics (ErrorEvent dispatch +
  page 5-arg handler, cancel suppresses console.error;
  tok loop-callback throws now call onerror via
  `__plutoCallOnerror`). En route: writer.close() waits
  queued writes in both stream implementations (api178.js
  + tok prelude; sink close used to overtake write jobs
  and lose chunks), QuickJS onerror made configurable.
  Differential: new `tests/dom_stage_wintertc.rs` sync
  11/11 + async 15/15 scripts identical, error-count pins
  (reported=1/prevented=0 both engines), worker-realm
  shape+firing identical. Gates: pluto-js lib
  feature-on 456/0/2, feature-off 418/0/2, rest/soap/
  domcore/cssobs/worker_canvas/ijk/l/page_proof/
  probe_table/tok_worker_sw all pass, tok_production
  1/1, tok-js tests/run.py ALL PASS +
  tests/runtime/run.py ALL PASS (27). Pre-existing
  unchanged: dom_stage_m 2/4 (WebGL), tok_deopt 0/1
  (Interrupted). Partials: URLPattern grammar subset
  (no IDNA/nested prefix-suffix), compression buffered
  (chunk boundaries/ratio not zlib's, gzip multi-member
  first-only), BYOB host streams TypeError, rejection
  intra-task log order can differ (outcome normalised),
  manual ErrorEvent dispatch does not invoke onerror,
  tok top-level script throw does not call onerror,
  DOMException proto toString own (tok Error toString
  gap), onerror message format differs per engine
  ("Error: x" QuickJS vs "x" tok).
- **RT3 WebAssembly. DONE local 2026-12-18
  (unpushed).** Design as built: one JS family
  `runtime/wasm_family.js` (~3.0k lines; parser + full
  validation via the spec abstract-stack/control-frame
  algorithm + deterministic interpreter), byte-identical
  copy at Pluto `crates/pluto-js/src/bindings/
  wasm_family.js` (Pluto copy exists so feature-off
  builds need no tok-js checkout for `include_str!`;
  `cmp` them). Homes: CLI prelude splice after
  node/deno/bun compat (`scripts/gen_runtime_prelude.py`);
  Pluto QuickJS via `api178.rs` every realm (QuickJS has
  no native WebAssembly — checked rquickjs-sys sources);
  Pluto tok-js as prelude part 18 (`build.rs` +
  `tokjs.tok.in`, snapshot hash updated). Family leaves a
  native WebAssembly alone if a host provides one.
  WinterTC score now: Pluto 43/43 interfaces + 25/25
  globals, CLI 43/43 + 25/25 (53/53 interface names
  counting WebAssembly's 10). Surface:
  compile/compileStreaming/instantiate/
  instantiateStreaming/validate/JSTag; Module
  (imports/exports/customSections), Instance (frozen
  exports), Memory (buffer/grow, grow-past-max
  RangeError per Node/Bun, old buffer detached),
  Table (get/set/grow/length), Global (value),
  Tag/Exception (is/getArg, stack undefined matching
  Node/Bun), Compile/Link/RuntimeError (Error chain).
  Engine: MVP numeric ops complete (i32/i64-BigInt/
  f32/f64, comparisons, clz/ctz/popcnt, rot, div/rem
  traps, float min/max/nearest/copysign, conversions,
  reinterpret, sign-extension, saturating truncation),
  multi-value, block/loop/if/br/br_if/br_table/return/
  unreachable, call/call_indirect/return_call/
  return_call_indirect (tail calls, trampoline),
  funcref/externref (ref.null/is_null/func, typed
  select), memories (all load/store widths+signs,
  size/grow, multi-memory memarg), tables
  (get/set/grow/size/fill/copy/init), globals,
  function/memory/table/global/tag imports+exports with
  link matching (missing module TypeError, missing/
  mismatched member LinkError), active+passive
  elem/data, memory.init/data.drop/elem.drop,
  memory.copy/fill, start function, custom sections,
  exception handling (tag section, throw/throw_ref,
  try_table catch/catch_ref/catch_all/catch_all_ref;
  JS import exceptions catchable via JSTag/catch_all,
  traps not catchable), extended-const arithmetic.
  Differential: CLI `tests/runtime/wasm_01..06` +
  `_wasm_helper.mjs` hand assembler (WAT in comments),
  identical stdout+exit under tok-js/Node v24.22.1/Bun
  1.4.4 (wasm_01 also identical under Deno 2.9.9);
  tok-only `10-wasm-partials` pins honest rejections.
  Pluto `tests/dom_stage_wasm.rs` 5 sync + 2 async
  scripts identical QuickJS vs tok-js (both run the
  family; no native QuickJS WebAssembly to differ from).
  Gates: tok-js `tests/run.py` ALL PASS,
  `tests/runtime/run.py` ALL PASS (66, was 60);
  pluto-js lib feature-on 456/0/2, feature-off 418/0/2,
  wintertc/domcore/rest/soap/cssobs/worker_canvas/ijk/l/
  page_proof/probe_table/tok_worker_sw/react_proof/
  wasm all pass, tok_production 1/1. Pre-existing
  unchanged: dom_stage_m 2/4, tok_deopt 0/1. En route:
  CLI prelude float writing rounded ties up
  (`Math.fround(16777217)` gave 16777218; DataView/
  Float32Array same) — `roundTiesEven` in
  `runtime/prelude.js`; Pluto tok prelude gained
  `ArrayBuffer.prototype.transfer`/
  `transferToFixedLength` (Memory.grow detach parity
  with QuickJS). Two pre-existing tok-js engine bugs
  worked around in the family, not fixed in `js.tok`:
  exceptions from `return f()` inside try-in-loop are
  lost, and `finally` is skipped after catch-rethrow.
  Partials (CompileError/TypeError/RangeError, never
  silent mis-execution): SIMD v128, threads/atomics +
  shared memory (no SharedArrayBuffer), GC types,
  function-references typed funcrefs/call_ref, legacy
  exception opcodes (try/catch/delegate/rethrow),
  memory64/table64, relaxed-SIMD, JSPI
  (`WebAssembly.promising` absent; Node/Bun have it),
  `.type()` reflection (absent in Node/Bun too),
  Exception.stack undefined (matches Node/Bun);
  resource caps: memory 16384 pages (1 GiB), table 10M
  elements, call depth 4096 (RuntimeError); NaN payloads
  not preserved through float ops; interpreter speed is
  interpreter-of-interpreter (fib(22) ~seconds in CLI;
  hot-path inlines for local.get/i32.add/sub/lt_s/eqz).
  Security: wasm code runs with the host realm's powers
  only through its imports; no sandbox claim beyond the
  engine's own memory bounds.
- **tok-wasm baseline JIT. DONE local 2026-12-18
  (unpushed; Approved both wasm directions
  17:31 MST, JIT first, tokc->wasm target next).**
  Design as built: when the tok-js engine hosts the
  family (CLI + Pluto tok-js; never QuickJS), each
  instance is offered for native compilation at
  instantiate time. The family serializes the
  validator's decoded IR into a flat packed-double
  stream; `tok-js/wasm_jit.tok` (~3.1k lines, leading
  `use` from `js.tok`) range-checks it as untrusted
  input, checks eligibility, and emits x86-64 baseline
  code (canonical i64 slots, operand stack in frame
  slots, W^X via the JS JIT's `tok_jit_alloc`/`seal`,
  depth + native-stack budget cells, shared
  `jsJitTicks` deadline routed through a host event so
  interrupts stay uncatchable). Bridge is the
  `__tokWasm` builtin mirroring `__tokHost` (captured +
  deleted by the family before page/user code; host
  trampolines in `jit_shim.c` and Pluto `tok_host.rs`
  mirrors, dispatch reference cfg-gated so feature-off
  Pluto links). Eligible: all MVP numeric/control
  (incl. br_table params/results, multi-value, select),
  locals/globals, direct calls/recursion, imports
  (JS functions, memory, table, global), funcref
  tables + call_indirect (own/foreign/null/mismatch),
  table get/set/grow/size/fill/copy/init, linear
  memory load/store/size/grow/fill/copy/init/drop,
  active+passive data/elem, start. Traps are
  interpreter-identical messages. Ineligible modules
  fall back whole-module to the interpreter with a
  reason code host-logged once per module
  (`tok-wasm: deopt <reason>` on stderr/host log, page
  console silent) and counted in the non-enumerable
  `__tokWasmStats()` test hook (modules/instances/
  native calls/host events/deopts/last reason/traps/
  sync bytes/fallbacks; `__tokWasmForceFallback` forces
  the interpreter for differential checks). Ineligible:
  exceptions/tags, tail calls, externref/exnref types,
  ref-typed params/results/globals (incl. table.get
  returning funcref to JS), >4 memories/tables, caps
  (512 types/funcs, 1024 globals, 512 locals, 1024
  operand depth, 65536 instrs/func, 256 segs, 4095
  br_table targets, 4 MiB code, 16 modules, 64
  instances, 4096 signatures, 1M native table entries,
  16384 elem items), unsupported initializers, JIT
  disabled/non-x86-64 host. QuickJS observables are
  unchanged (no bridge, always interprets).
  Memory/table/global sync: internal entities copy in
  once at instantiate and never sync (compute fast
  path); imported/exported (visible) entities sync in
  before and out after every native call and around
  every JS host callback, so reentrant imports that
  mutate exported state and call back in observe
  interpreter-identical state, and pre-trap mutations
  are visible. Large-memory fix (2026-12-18): the JS
  byte array behind ArrayBuffer (one packed double per
  byte) trapped the engine at ~1 MiB -- doubling growth
  past the dv pool, and the region-allocator OOM
  dummy-offset copy loop walked off the pool instead of
  unwinding with the catchable RangeError (plain JS
  numeric arrays trapped the same way; copy loops now
  check the dummy sentinel). ArrayBuffers >= 64 KiB in
  both preludes (CLI + Pluto dom) are native mmap
  buffers via the `__tokBytes` bridge (registry +
  generation-tagged handles in `wasm_jit.tok`, freed on
  realm reset/snapshot fixups, stale snapshot handles
  reallocate zeroed); a wasm instance shares that
  backing as its linear memory (refcounted, so a
  reentrant grow/detach cannot munmap under a live
  native frame), so large-memory sync is zero-copy --
  copy-syncing tokc.wasm's ~39 MiB memory around every
  import was 6.5 GB of memcpy. Small memories keep the
  byte-array bulk copy (`__tokWasmBytes` hook in both
  preludes returns array or handle; shadow-array JS
  copy if absent). Emit buffer raised 256 KiB -> 4 MiB
  (tokc.wasm deopted code-too-big into the interpreter,
  then hit the memory trap; arena 288 -> 320 MiB BSS
  funds emit + fixups).
  Differential: CLI `tests/runtime/wasm_08-large-memory`
  (grow 1/4/16 MiB JIT + forced fallback, import
  observing/mutating 16 MiB memory, JS-side grow,
  large ArrayBuffer/DataView/transfer) and
  `wasm_07-tok-wasm`
  (imports/reentrancy, tables/call_indirect, memory
  sync/grow-detach, passive data, traps, trunc_sat
  clamp, multi-value, br_table, start, exceptions
  fallback, force-fallback equivalence, 4-arg distinct
  defined+import calls) identical stdout tok-js/Node/
  Bun; tok-only `06-tok-wasm` pins stats, exact trap
  messages, fallback reason, bridge hiding. Pluto
  `dom_stage_wasm` gained `tok-wasm-native` (sync 6/6
  scripts incl. large-memory,
  async 2/2 identical QuickJS vs tok native incl. trap
  messages + silent console; deopt lines on host
  stderr only for the exceptions scripts). Gates:
  tok-js `tests/run.py` ALL PASS (45),
  `tests/runtime/run.py` ALL PASS (70); pluto-js lib
  feature-on 465/0/2, feature-off 427/0/2;
  tok_production 1/1. Bench (kernels module, shared
  CPU so ranges are wide; exported 4-page memory sync
  included in tok numbers): tok native ms/call across
  runs fib24 0.18-2.9, loopsum10^7 4.7-64,
  sieve100k 0.19-5.8, matmul64 0.23-8.0,
  mandel200 2.6-33.5; Node same session fib24
  0.17-0.22, loopsum 3.4-3.9, sieve 0.20-0.28,
  matmul 0.23-0.32, mandel 2.5-2.7 — tok overlaps Node
  at best under load, typically a few-x behind; the
  scratch prototype measured 4.5-9.4x native on a
  quieter CPU. Interpreter small tier for scale
  (force-fallback, same session): fib22 ~1.9 s,
  loopsum200k ~10.3 s, sieve20k ~4.3 s, matmul32
  ~6.0 s, mandel100 minutes (prototype measured
  240 s); native is ~4 orders of magnitude faster
  than interpreting.
  Instantiate cost in tok-js is 0.24-0.43 s for the
  kernels module vs Node ~0.7 ms, dominated by the JS
  validator+serializer running in tok-js (translator
  itself sub-ms in the prototype); compile is lazy at
  first instantiate, cached per Module. En route fixes:
  family `truncToInt` saturating u64 clamp now wraps
  to -1n (was 2^64-1n); scratch arg/result slots made
  ascending in memory (descending slots permuted
  multi-arg call arguments — prototype differential
  missed distinct multi-arg calls); CLI prelude
  `writeFloat` + Pluto dom `floatToBytes` exponent
  renormalisation (`log2(2^63-1024)` rounded up,
  DataView f64 bits landed as 2^63); tokc entry points
  now call `tok_init` when exports exist (first export
  call from C re-ran global initialisers and exhausted
  the arena; both compilers fixed, bootstrap fixpoint
  byte-identical, tok-lang tests 224 pass / 118 fail
  all missing rv64-emu binary). Partials: instance
  slots (64) leak until realm reset if a page drops
  Instances (bounded, then interpreter fallback);
  mixed interpreted+native call depth can exceed the
  4096 cap (native depth/stack-budget cells still
  protect the native stack); NaN payloads not
  preserved; SSE4.1 `roundsd` assumed on x86-64 hosts;
  small visible-memory sync copies the whole memory per
  call (512 KiB/call for the kernels module) — internal
  and large (native-backed, shared) memory avoid it;
  native-buffer slots (16384, 2 GiB total) leak until
  detach/transfer/reset (no GC finalisation of
  ArrayBuffer objects yet), and copying a >~2 MiB
  buffer into a plain JS array (Blob/TextDecoder over
  huge buffers) is a RangeError partial. Tok->wasm
  target has since landed (tok-lang docs/WASM.md);
  tokc.wasm self-compiles byte-identically under this
  JIT.
- **RT4 Node compat (CLI only). DONE local 2026-12-18
  (unpushed).** Design as built: `runtime/node_compat.js`
  (~4.6k lines) spliced into the prelude closure by
  `scripts/gen_runtime_prelude.py` at a marker in
  `runtime/prelude.js`, sharing host bridge/timers/typed
  arrays/inspect with the WinterTC layer; host ops extended
  to 9010–9099 in `jit_shim.c` (process/os snapshot JSON with
  base64 path/env fields, exit/write/stdin-poll/hrtime/usage/
  chdir/env/kill/umask, fs stat/read/write/readdir/mkdir/rm/
  rename/copy/truncate/chmod/access/realpath/symlink/link/
  readlink/utimes/mkdtemp/open/read/write/close/fstat/fsync/
  ftruncate/fchmod, dns getaddrinfo, getifaddrs, signal
  watch/poll, exit-code store). `cli.tok` hands argv/script
  to the shim, runs .cjs/plain .js as CommonJS and .mjs/
  module-syntax .js as ESM under a `file://` specifier
  (`import.meta.url` fixed), prefetches the import graph by
  literal scan through the prelude resolver
  `__tokResolveEsm` (relative/bare `node_modules`/package
  `exports` conditions/CJS+JSON interop synthetic modules),
  and returns `process.exitCode`. Pluto path verified clean:
  temporary example probe (deleted after) read
  process/Buffer/require/module/exports/__dirname/
  setImmediate/global all `undefined` in a TokJsRealm.
  Surface: process (argv/env proxy/cwd/chdir/exit/exitCode
  undefined-until-set/platform/arch/version/versions/pid/
  ppid/stdin/stdout/stderr/nextTick/hrtime+bigint/
  memoryUsage/cpuUsage/uptime/kill/umask/getuid…, exit/
  beforeExit/uncaughtException/unhandledRejection/warning/
  signal events — SIGUSR1 kill-self probed), Buffer
  (Uint8Array subclass via proto splice + brand; utf8/
  utf16le/latin1/ascii/base64/base64url/hex, from/alloc/
  allocUnsafe/concat/isBuffer/byteLength/compare, slice+
  subarray share memory, write/fill/copy/indexOf/includes,
  read/write UInt/Int 8/16/32 LE/BE + variable LE/BE,
  Float/Double, BigUInt64/BigInt64, swap16/32/64, toJSON,
  `<Buffer …>` inspect), timers (setImmediate/clearImmediate
  Immediate objects; setTimeout/setInterval now return
  Timeout objects ref/unref/hasRef/refresh — supersedes
  RT1's WinterTC numbers, matching Node/Bun), fs sync +
  callback + promises (readFile/writeFile/appendFile/stat/
  lstat/fstat/readdir+Dirent/mkdir recursive/rm/unlink/
  rmdir/rename/copyFile/cp/exists/access/realpath/readlink/
  symlink/link/truncate/chmod/utimes/mkdtemp/open/close/
  read/write/readv/writev/fsync/fdatasync/opendir,
  createReadStream/createWriteStream, FileHandle basics,
  constants, errno→code errors with path/syscall), path
  (posix full + win32 shape: join/resolve/dirname/basename/
  extname/parse/format/relative/normalize/isAbsolute/sep/
  delimiter/matchesGlob), os (platform/arch/homedir/tmpdir/
  cpus model+speed+times/totalmem/freemem/hostname/type/
  release/version/machine/loadavg/userInfo/
  networkInterfaces/constants/EOL/devNull), events
  (EventEmitter on/once/off/emit/listeners/rawListeners/
  prepend/removeAllListeners/setMaxListeners, `error` throw,
  newListener/removeListener, `events.once` promise),
  stream (Readable/Writable/Duplex/Transform/PassThrough,
  pipe/unpipe, readable.from, async iteration, pipeline/
  finished + promises forms, toWeb/fromWeb, destroy),
  util (format/inspect/promisify/callbackify/types/
  deprecate/debuglog/inherits/isDeepStrictEqual), url
  (fileURLToPath/pathToFileURL/parse/format), require/
  CommonJS (relative/absolute/bare `node_modules` walk,
  scoped packages, package.json main + exports subpaths/
  patterns/conditions, JSON require + cache identity,
  circular partial exports, module/exports/__dirname/
  __filename, require.resolve/cache/main/extensions,
  createRequire, builtinModules/isBuiltin), `node:` + bare
  builtin specifiers in ESM, plus assert, querystring,
  string_decoder, zlib (sync/callback/streams), crypto
  random family, dns.lookup(+promises), http/https client
  via fetch (get/request, IncomingMessage shape), tty,
  readline basics, vm runInThisContext/Script, timers/
  promises, stream/web+consumers, async_hooks
  AsyncLocalStorage (sync-scope only), perf_hooks/
  diagnostics_channel/trace_events shapes. Honest stubs
  throwing `ERR_NOT_IMPLEMENTED`: child_process, net/http/
  https servers, tls/http2/dgram/cluster/inspector/repl,
  crypto createHash/Hmac/ciphers/sign/pbkdf2/scrypt,
  fs.watch/watchFile, vm contexts, worker_threads.Worker,
  util.parseArgs, zlib brotli/zstd. Differential:
  `tests/runtime/node_01..16` (16 scripts, fixtures in
  `tests/runtime/node_fixtures/` incl. fake node_modules)
  identical stdout+exit under tok-js/Node v24.22.1/Bun
  1.4.4 with harness-fed argv/env/stdin and temp-dir fs
  tests; full `tests/runtime/run.py` ALL PASS (44),
  `tests/run.py` ALL PASS, Pluto pluto-js lib feature-on
  456/0/2, tok_production 1/1. En route engine fixes in
  `js.tok` (shared with Pluto, both gates green): `var` in
  blocks/for-init now binds the hoisted function slot
  instead of a block shadow (`for (var i…) {} i` read
  undefined in functions — exposed by the CJS wrapper), and
  `CAP_STR` 262144→393216 (prelude strings ate the
  live-set margin, tests/27 OOM; +5.2 MiB pools).
  Partials: async fs IO is synchronous on the main thread
  (callback-queued only, no threadpool); `require()` of ESM
  throws `ERR_REQUIRE_ESM` (Node 24 allows some);
  non-literal dynamic `import()` of a not-yet-loaded file
  cannot resolve (literal imports prefetched; no engine
  host-retry hook); CJS named-export detection for ESM
  interop is static-regex (exports.x / module.exports.x /
  defineProperty / object-literal keys); nextTick is a
  microtask (a promise reaction queued earlier in the same
  task can run first, Node drains nextTick first);
  `process.versions.node` reports the tok-js version;
  memoryUsage heap fields are rss-shaped; allocUnsafe is
  zero-filled; stdin is poll-based (10 ms loop cap while
  active); startup cost roughly doubled with the prelude
  (~385 KB JS parsed per run, ~0.45 s user on a loaded
  sandbox vs RT1 ~65 ms — lazy-load/snapshot follow-up).
  Security: CLI local runtime powers (fs/process/network),
  no sandbox claim; Pluto page realm gains none of it.
- **RT5 Deno + Bun namespaces. DONE local 2026-12-18
  (unpushed).** Deno 2.9.9 installed locally (`~/.deno`, no
  sudo/account) as a real oracle beside Bun 1.4.4. Design as
  built: `runtime/deno_bun_compat.js` (~2.8k lines) spliced
  into the prelude closure after `node_compat.js` by
  `scripts/gen_runtime_prelude.py`, sharing host
  bridge/timers/typed arrays/Blob/Request/Response/process/fs;
  host ops extended to 9060–9089 in `jit_shim.c` (spawn
  fork/exec with pipe capture + exec-error pipe so missing
  executables throw synchronously, localhost HTTP server
  accept/read/respond, password hashing via dlopen'd
  libargon2/libcrypt, lseek). Spawned children and servers
  are ref'd loop work (keepalive interval + 5 ms poll cap in
  an outer `loopStep` wrapper; cleared on exit/stop so
  beforeExit/exit still fire). Pluto path verified clean:
  temporary example probe (deleted after) read
  Deno/Bun/process/Buffer/require all `undefined` in a
  TokJsRealm. Versions are honest: `Bun.version` /
  `Deno.version.deno` report the tok-js version,
  `Bun.revision` is `tok-js-<version>`.
  Bun surface: `file` (Blob subclass shape: snapshot
  size/type/name, text/json/bytes/arrayBuffer/stream/slice/
  exists/writer), `write` (path/BunFile/fd/stdout sink ×
  string/Blob/Response/Request/stream, `createPath`), `serve`
  (fetch handler + routes object incl. method maps, port/
  hostname/url/pendingRequests/stop/reload/ref/unref/
  requestIP), `spawn`/`spawnSync` (array + `{cmd}` forms,
  cwd/env/stdin Blob-bytes-pipe/stdout/stderr pipe-inherit-
  ignore, pid/exited/exitCode/signalCode/killed/kill/ref/
  unref/onExit/signal/timeout, ENOENT throw shape), `version/
  revision/env/argv/main`, `sleep/sleepSync`, `hash` (wyhash64
  exact vs oracle incl. seed + long inputs), `CryptoHasher`
  (md5/sha1/sha224/sha256/sha384/sha512/sha512-256/
  blake2b256/blake2b512, update/digest-resets/copy/static
  hash; MD5/SHA* classes), `password` (real interoperable
  argon2id + bcrypt via host libs — Bun-generated hashes
  verify in tok-js and vice versa in the differential;
  honest NotSupported throw when the library is absent),
  `$` shell (tagged template, quoted interpolations, pipes,
  text/json/blob/arrayBuffer/lines/quiet/nothrow/throws/
  cwd/env, ShellError shape — backed by `/bin/sh -c`, not
  Bun's shell grammar), `Transpiler` shape stub (real
  scan/scanImports regex pass; transformSync identity for JS
  loaders, honest NotSupported throw for TS/TSX/JSX),
  stdin/stdout/stderr sinks, `which`, `nanoseconds`,
  `inspect`, `deepEquals`, `escapeHTML`,
  `fileURLToPath/pathToFileURL`, `resolveSync`, `"bun"`
  module specifier (named + default, ESM and require).
  Deno surface: `args/env` (get/set/delete/has/toObject)/
  `cwd/chdir/exit/pid/ppid/version/build/mainModule/
  execPath/uid/gid/hostname/osRelease/loadavg/memoryUsage/
  cpuUsage/consoleSize/isatty/noColor/umask/inspect`,
  fs async+sync pairs (readTextFile/writeTextFile/readFile/
  writeFile/mkdir/remove/stat/lstat/readDir async-iterable+
  sync/open/create/copyFile/rename/truncate/chmod/utime/
  link/symlink/readLink/realPath/makeTempDir/makeTempFile,
  FileInfo/DirEntry shapes, Deno error classes with Deno
  message shape `No such file or directory (os error 2):
  readfile '<path>'`), `serve` (handler + options.handler,
  addr/finished/shutdown/ref/unref/onListen/onError/
  AbortSignal, remoteAddr info), `permissions`
  query/request/revoke/querySync + PermissionStatus/
  Permissions (state `granted`, partial false — documented
  bound: local runtime, no sandbox, revoke cannot drop OS
  powers; invalid name TypeError message matches Deno),
  `errors` namespace (all 25 classes, Error subclass shape),
  `test()` registration (name/fn + options forms; registered
  tests do not run outside a test runner, matching
  `deno run`; no tok-js test-runner mode in RT5),
  stdin/stdout/stderr FsFile shape (rid/read/write/readSync/
  writeSync/readable/writable/isTerminal), `Command`/
  `ChildProcess` (output/outputSync/spawn, args/cwd/env/
  clearEnv/stdin/stdout/stderr piped-inherit-null, status/
  kill/output/ref/unref, NotFound spawn error shape),
  addSignalListener/removeSignalListener, refTimer/
  unrefTimer, SeekMode. Honest stubs throwing
  NotSupportedError: Bun.build/connect/listen/plugin/
  udpSocket/mmap + serve WebSocket upgrade/TLS; Deno.connect/
  listen/dlopen/watchFs/upgradeWebSocket/createHttpClient/
  resolveDns/bench/lint + legacy run/spawn.
  Differential: `tests/runtime/bun_01..07` identical
  stdout+exit under tok-js/Bun 1.4.4, `tests/runtime/
  deno_01..07` identical under tok-js/Deno 2.9.9 (`deno run
  -A`; harness falls back to sibling `.expected` files,
  labelled, when no Deno binary is found), plus tok-only
  `09-rt5-stubs`; full `tests/runtime/run.py` ALL PASS (59),
  `tests/run.py` ALL PASS, Pluto pluto-js lib feature-on
  456/0/2 (one exact-float virtual-clock assert flaked once
  at 455/1/2, passed on rerun and in the clean full rerun),
  tok_production 1/1. En route engine fix in `js.tok`
  (shared with Pluto): tagged-template substitutions are
  split by position, not node kind — a string-literal
  substitution (`Bun.$`echo ${"x"}``) trapped
  index-out-of-bounds. Partials: servers are
  one-request-per-connection (`Connection: close`), buffered
  bodies, ~2 s request-read deadline, no WebSocket/TLS;
  spawn stdout/stderr accumulate in memory (streams are
  views over the accumulation), exit reported only after
  pipes drain (a grandchild holding a pipe delays it),
  spawnSync blocks the loop while poll-draining; `$` is
  POSIX sh, not Bun shell grammar/builtins; Transpiler does
  not strip types or reformat; CryptoHasher MD4 + keyed
  HMAC unsupported; Deno async fs IO is host-sync with queued
  completion (RT4 shape), `Deno.stdin.readSync` is
  non-blocking best-effort, no `npm:`/`jsr:`/`https:`
  specifiers, no Deno test runner; Bun.file size/type are
  creation snapshots (matching Bun) and reads truncate to
  the snapshot. Security: CLI local runtime powers
  (spawn/serve/fs), no sandbox claim; Pluto page realm gains
  none of it.
- **RT6 React proof. DONE local 2026-12-18 (unpushed).**
  Vendored verbatim (licence headers + MIT `LICENSE`,
  `PROVENANCE.md` in each fixture dir; copied from the
  on-box-proofs-tracker `node_modules` on disk, no CDN, no
  bundler): react 19.2.5 + react-dom 19.2.5 + scheduler
  0.27.0 production CJS. Pluto fixture
  `crates/pluto-js/tests/fixtures/react/` (react, react-dom,
  react-dom-client, scheduler); CLI fixture
  `tests/runtime/react_fixtures/node_modules/` (same plus
  react-dom/server node + legacy builds and minimal local
  package.json manifests). App code is `React.createElement`
  calls -- classic-runtime JSX transform output shape; no
  JSX/bundler claim (Bun-bundled second proof and any JSX
  transform stay future/the maintainer's call).
  Pluto: `tests/react_proof.rs` runs one byte-identical app
  script in tok-js and QuickJS realms (tiny CJS shim mapping
  react/react-dom/react-dom/client/scheduler +
  `process.env.NODE_ENV` production; page realm gains no
  Node globals): createRoot + flushSync mount, useState +
  useEffect/cleanup, click (`.click()` and dispatched
  MouseEvent) increments 0->1->2, keyed list shuffle
  (reorder + relabel + remove + add, same DOM node kept for
  the moved key), controlled input onChange (native-setter
  typing shape), unmount, remount, unmount. Observables
  identical between engines after every step: container
  innerHTML, textContent, structure counts, effect log,
  keyed-node identity/order, console lines, zero script
  errors. 1/1.
  CLI: `tests/runtime/react_01-server.js` requires the
  vendored packages through the RT4 CJS loader
  (createRequire anchor) and renders the same component
  tree (useState/useMemo/useContext/useEffect, keyed list,
  fragment, style object, checked input, escaping) with
  `renderToString` + `renderToStaticMarkup`; stdout
  identical under tok-js/Node v24.22.1/Bun 1.4.4.
  Gaps found and fixed en route (both engines toward spec):
  `Node.prototype.nodeValue` was missing in Pluto's tok-js
  prelude AND QuickJS bindings -- React's
  `commitTextUpdate` set a plain expando, so re-rendered
  text never reached the DOM (count stayed 0 while effects
  ran); accessor now reads/writes character data for
  Text/CDATA/PI/Comment and null/ignore otherwise, probed
  in the proof. CLI large-source transport was quadratic/
  OOM at React size: engine `flattenStr` now memoises ropes
  in place and `strSliceUnits` has an ASCII byte fast path
  (`s[i]` over a 200k string: >15s -> 0.13s); prelude
  base64/UTF-8/Buffer string building is chunked
  parts+join with an ASCII-run decode (per-char rope concat
  hit the string pool cap); module sources cross the host
  bridge as raw text (new CLI-only host op 9090) instead of
  b64 -> byte array -> Buffer -> toString, which OOM'd
  loading the 536KB react-dom-client (now ~0.5s end to end;
  fs binary reads keep the exact b64 path). Gates:
  react_proof 1/1, pluto-js lib feature-on 456/0/2,
  feature-off 418/0/2, tok_production 1/1,
  dom_stage_wintertc 3/3 + dom_stage_domcore 4/4,
  tok-js `tests/run.py` ALL PASS,
  `tests/runtime/run.py` ALL PASS (60). Pre-existing
  unchanged: dom_stage_m 2/4, tok_deopt 0/1. Partials: no
  hydration/Suspense/streaming-server (renderToPipeableStream
  untested), no JSX transform, production builds only
  (development build's extra checks unproven), controlled
  input proven via native setter + dispatched input event,
  not real keystrokes; large binary `fs.readFileSync`
  still rides the b64 path.

Local only, unpushed. Next step is the maintainer's pick of round order.
