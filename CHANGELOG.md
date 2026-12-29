# Changelog — tok-js

Semantic versioning by stage/round: patch = small bugfixes,
minor = bigger features, major = breaking. tok-js follows the
Tok family version, recorded in `VERSION`.

## Unreleased

Streams depth: BYOB byte streams (tests 260-268).

- Real `ReadableStream({type: "bytes"})` implementation
  replacing the shape-only BYOB stub: pull-into
  descriptors back `ReadableStreamBYOBReader.read(view,
  {min})` (view buffer transferred/detached, fresh view
  returned, element-alignment leftovers re-queued),
  `ReadableByteStreamController.byobRequest` with
  `respond` / `respondWithNewView` (partial-min fills,
  stale-request invalidation), enqueue filling/splitting
  pending descriptors, `autoAllocateChunkSize` default
  reads (enqueue to a pending default read delivers the
  whole chunk), byte-stream `desiredSize`/backpressure
  (default high-water mark 0, strategy `size` rejected),
  close-with-pending-read via `respond(0)`, error/cancel/
  releaseLock against pending reads, and byte-stream
  `tee()` branches (BYOB demand sizes source reads).
  Differential vs Node 24 in tests 260-268.
- ReadableStream `start` now runs synchronously and
  `pull` synchronously once started (initial pull still
  waits for the start promise), matching Node ordering
  for default streams too; `releaseLock` with a pending
  read rejects it instead of throwing.
- Honest limits: invalid `autoAllocateChunkSize` values
  other than 0 throw a plain TypeError where Node 24
  reports an internal bug; tee branches with different
  BYOB view sizes share the first demand's chunk
  boundaries (bytes correct, chunking may differ).
  Worker structured-clone depth was
  not touched in this slice.

- Fix Pluto embedding build: `js.tok` called `getenv`
  (Date zone-name lookup) assuming a Tok builtin extern
  that does not exist; only `cli.tok` declared it, so the
  CLI built but Pluto's `tokc --lib` embed failed with
  "unknown function getenv". Declaration moved into
  `js.tok`, removed from `cli.tok` (duplicate extern is
  an error).

Temporal depth (tests 250-258).
Replaces the 239 Temporal.Instant subset in
`runtime/deno_bun_compat.js` with the full most-used
surface: PlainDate, PlainTime, PlainDateTime,
ZonedDateTime, Duration, Instant (deepened), Now, plus
PlainYearMonth/PlainMonthDay -- from/compare/equals,
add/subtract/with, until/since (largest/smallest unit,
rounding modes/increments), round, total, toString
options, toJSON, valueOf-throws, getISOFields,
toLocaleString, and the cross-type conversions
(toPlainDate/Time/DateTime, toZonedDateTime,
toInstant, Date#toTemporalInstant). ZonedDateTime does
DST gap/fold disambiguation, offset prefer/use/reject,
calendar-units-on-the-wall-clock vs exact time units,
hoursInDay/startOfDay. Both modern spellings
(calendarId/timeZoneId, Now.timeZoneId()) and the older
draft spellings Node 24 exposes under
--harmony-temporal (calendar/timeZone objects,
Now.timeZone(), legacy Calendar/TimeZone classes) are
present. Differential tests vs Node need
`node --harmony-temporal` (Node 24 gates Temporal
behind that flag; tests/run.py runs Node without it, so
250-258 guard like 239 and assert wherever Temporal
exists). Honest bounds: iso8601 calendar only (other
calendars throw RangeError, same as Intl); named zones
are the Intl rule table (~50 zones, modern DST rules --
historical rule changes are not modelled) plus offset
zones and Etc/GMT+-n, unknown IANA names throw
RangeError; America/Santiago's first-Saturday rule is
computed directly since the table cannot express it.

Node/Bun/Deno parity rounds 225-249 (tests 225-249),
most-used first, pushed at e87df9e8. Audit after:
zero missing global prototype/static members vs Node 24
and vs Bun 1.4.4 (own-property audit), zero missing
builtin modules vs either (79 listed: Node 72 + bun,
bun:ffi, bun:jsc, bun:sqlite, bun:test, undici, ws).

- Buffer: Uint/BigUint aliases, encoding slice/write
  family, inspect/offset/parent/toLocaleString,
  copyBytesFrom/of (225-227).
- Legacy initMessageEvent/initCustomEvent (Bun/spec
  behaviour; Node's is a no-op), PerformanceMark/Measure/
  ResourceTiming own toJSON + fields, performance
  nodeTiming/timerify/markResourceTiming, TextEncoder/
  DecoderStream own readable/writable, SubtleCrypto
  .supports + KEM shape (honest TypeError), Request
  .attribute (228-233).
- Map/WeakMap getOrInsert/getOrInsertComputed, Iterator
  chunks/windows/includes/join + concat/zip/zipKeyed,
  Headers count/getAll/toJSON, URLSearchParams/FormData
  length/toJSON + FormData.from, ReadableStream
  text/json/bytes/blob + reader readMany, Request/Response
  textStream, Event prototype constants, fetch.preconnect,
  crypto.timingSafeEqual (234-238).
- Temporal.Instant subset + Date#toTemporalInstant (not
  full Temporal), WebSocket pause/resume/ping/pong/
  terminate/isPaused/URL, Blob/File Bun extensions
  (json/formData/exists/stat/delete/write/writer),
  Worker global over a child process with JSON-line
  postMessage (no transferables), alert/confirm/prompt/
  postMessage, HTMLRewriter subset, Build/Resolve
  Message/Error shape, ShadowRealm evaluate subset
  (239-246).
- Modules: internal _http/_stream/_tls aliases,
  inspector/promises, node:test/reporters, node:sea
  (honest isSea false), node:sqlite DatabaseSync subset
  (CREATE/INSERT/SELECT/UPDATE/DELETE, ? params; file
  persistence is JSON, NOT the SQLite file format),
  bun:ffi/bun:jsc honest stubs, bun:sqlite, bun:test,
  undici, ws (247-249). builtinModules now lists Node's
  exact names plus the Bun set.

Intl big round (tests 219-224).

- `Intl` namespace in new `runtime/intl.js`, spliced into
  the CLI prelude by `scripts/gen_runtime_prelude.py`:
  NumberFormat (decimal/currency/percent/unit, compact/
  scientific/engineering, sign/rounding options, parts,
  ranges), DateTimeFormat (dateStyle/timeStyle, fields,
  parts, ranges, ~30 IANA zones with DST rules), Collator,
  PluralRules (cardinal/ordinal, ~14 languages),
  ListFormat, RelativeTimeFormat, Locale (parse/maximize/
  minimize), DisplayNames, Segmenter (grapheme/word/
  sentence), DurationFormat, getCanonicalLocales,
  supportedValuesOf, supportedLocalesOf.
- Honest locale data, not full CLDR: full rules for en
  (US/GB/IN), de, fr, es, it, pt, nl, ja, zh, ko, ru, pl,
  ar, sv, fi, da. A locale outside the data resolves to
  en-US and says so in resolvedOptions. Non-gregory
  calendars and unknown time zones throw RangeError.
- Number/BigInt/Date `toLocaleString` family now routes
  through Intl, so locales/options are honoured.
- Engine: `String.prototype.localeCompare` applies sv/fi,
  da, es letter-order tailoring from the locale argument.
- Caveat: Pluto's page realm still has its own Intl layer;
  `runtime/intl.js` is shaped to be shared with it later.

`using` / `await using` big round (tests 212-218 + module
212). (Pushed 2026-12-29 at fa21437b; tests 187-211 at
0524fd25; 183-186 at 060d02d4.)

- Explicit resource management declarations: `using` and
  `await using` in blocks, function/module/script top level,
  classic-for and for-of/for-await heads, generators and
  async generators, class static blocks. Reverse-order
  disposal, null/undefined skipped, method captured at
  registration (before binding initialisation, so a dispose
  getter sees TDZ), assignment to a using binding is a
  TypeError, SuppressedError aggregation on abrupt exits.
  `await using` prefers `Symbol.asyncDispose`, falls back to
  `Symbol.dispose` and awaits its result; async disposal
  yields a microtask iff an await-using registration
  executed. `using` stays an ordinary identifier outside
  declaration position. Eval top level and direct switch
  cases reject using declarations, as in V8.
- DisposableStack/AsyncDisposableStack integration: stacks
  dispose at block exit under `using`/`await using`;
  `use()` error messages and prototype member order match
  Node; empty `disposeAsync()` resolves immediately.
- Differential tests run Node with
  `--js-explicit-resource-management` (Node 24 gates the
  syntax behind that V8 flag; tok-js implements it
  unconditionally). Known Node flag bugs not copied:
  classic-for double disposal in some shapes, segfault on
  `await using` in a classic-for head (tok-js implements
  it), rejected sync-fallback promise escaping try/catch.
- Caveat: disposal helpers live in the CLI runtime prelude
  (`__tokUsing*`, locked globals). Pluto's page realm needs
  the same helpers before page code can use `using` there.

25 WPT/Test262 rounds (tests 187-211), most-used first,
differential vs Node. Pushed 2026-12-29 at 0524fd25.

- Builtin constructor `prototype` descriptors locked
  (non-writable/non-enumerable/non-configurable); ordinary
  and generator function prototype assignment before first
  read keeps its descriptor, class prototype/name/length
  assignment ignored sloppy and throws strict; strict
  assignment to locked globals (undefined/NaN/Infinity)
  throws (tests 187, 188, 191).
- `Array.prototype` is an array exotic object (test 189).
- Math/JSON/Reflect members non-enumerable, Math constants
  locked (test 190).
- Web interface constructors: locked prototype + spec
  length (MessagePort/MessageChannel writable exception);
  WebIDL prototype members enumerable (tests 192, 197).
- `Error.isError` counts DOMException, rejects lookalikes
  (test 193). `%TypedArray%` prototype constructor chain
  (test 194). Iterator/DisposableStack/SharedArrayBuffer
  shape, per-kind iterator Symbol.toStringTag (test 195).
- Most-used web/global function name+length: console,
  timers, fetch, atob/btoa, structuredClone, crypto,
  performance, URL statics, AbortSignal statics, DataView/
  TypedArray methods (test 196).
- Event legacy shape: locked constants on constructor
  only, cancelBubble/returnValue accessors, initEvent
  (test 198). DOMException legacy constants exact and
  locked, name/message prototype getters (test 199).
- Web method lengths: optional args don't count
  (test 200). `Blob.prototype.textStream`,
  `ReadableStream.prototype.values` (test 201).
- Request duplex/isHistoryNavigation/isReloadNavigation
  (test 202). WebSocket prototype shape (test 203).
  Navigator browser flags (test 204). Performance is an
  EventTarget with onresourcetimingbufferfull (test 205).
  crossOriginIsolated/isSecureContext globals (test 206).
- QueuingStrategy highWaterMark prototype getter,
  CompressionStream readable/writable (test 207). BYOB
  interface shape, honest TypeError on use (test 208).
  URLPattern hasRegExpGroups + port defaulting (test 209).
  MessagePort hasRef, BroadcastChannel ref/unref
  non-enumerable (test 210). LockManager/Scheduler
  prototype members enumerable (test 211).
- Prelude fix: Deno and Node ChildProcess no longer
  collide through function hoisting; Buffer prototype
  assignment removed (iface locks it).

Earlier in this cycle (tests 183-186, pushed):

- Iterator helpers: `Iterator` global (abstract, subclassable,
  `Iterator.from`) and prototype `map`/`filter`/`take`/`drop`/
  `flatMap`/`toArray`/`forEach`/`some`/`every`/`find`/`reduce`
  on the shared iterator prototype (test 183).
- `DisposableStack` / `AsyncDisposableStack`: use/adopt/defer/
  move/disposed, reverse-order disposal, SuppressedError
  aggregation. The `using` declaration syntax is still parser
  work (test 184).
- `SharedArrayBuffer` + `Atomics` load/store/add/sub/and/or/
  xor/exchange/compareExchange/isLockFree/notify/wait/
  waitAsync/pause. Honest limit: single-realm, no cross-worker
  sharing, crossOriginIsolated stays false (test 185).
- `Navigator` constructor (navigator instanceof Navigator),
  `PerformanceObserverEntryList` spec name, and
  `PerformanceResourceTiming` type (test 186).

## 0.8.0 — 2026-12-26

25 WPT/Test262 rounds (tests 158-182), most-used first,
differential vs Node.

- Numeric literals with trailing dot: `5.`, `5.e2`,
  `5..toString()` (test 158).
- `process.nextTick` numeric arguments no longer corrupted
  by packed-double args storage (test 159).
- `Object.assign` Set with Throw=true: non-writable and
  non-extensible targets throw, partial assignment order
  preserved (test 160).
- Sealed array length shrink blocked by non-configurable
  elements, strict-mode TypeError (test 161).
- Circular `Array.prototype.join`/`toString` join the cyclic
  element as empty string instead of crashing (test 162).
- TypedArray species: subclass results for subarray/slice/
  map/filter, Symbol.species overrides; toSorted/
  toReversed/with stay plain kind. Derived-class `super()`
  object result becomes `this`, so TypedArray/String/Number
  subclasses initialise correctly (test 163).
- `%TypedArray%.from` array-like sources read every index,
  holes become undefined for the mapFn (test 164).
- `JSON.parse` reviver third argument `context.source` for
  parsed primitives, nested-parse safe (test 165).
- Proxy trap ordering: Object.keys/values/entries and
  Object.assign interleave descriptor/get/set per key
  (test 166).
- V8 error wording: Reflect.apply/construct, Promise
  chaining cycle, property descriptor, sort comparator
  (test 167).
- `Error.stack` is a lazy V8-style accessor: name/message
  and prepareStackTrace before first access count, then
  cached; assignment sticks. Private-brand TypeErrors name
  the member/class (test 168).
- Node `util.parseArgs` single-character options are their
  own short form, values has null prototype, unknown short
  option wording; `util.types.isProxy` sees real proxies
  via a captured engine helper (test 169).
- `util.inspect` Promise settled state (fulfilled/pending/
  rejected, subclass label, own properties) without
  attaching handlers; compact=N keeps only subtrees of
  height <= N on one line (test 170).
- Legacy `url.format(object)` assembly (test 171).
- `zlib.crc32` for string/Buffer/TypedArray/DataView with
  optional initial value. Brotli/zstd remain honest stubs
  (test 172).
- URLPattern optional segments: `/:name?` and `/:name*`
  make the slash optional, `/:name+` spans segments
  (test 173).
- `util.promisify(child_process.exec/execFile)` resolves
  `{stdout, stderr}`, failures carry stdout/stderr/code
  (test 174).
- `fs.statSync`/`lstatSync`/`fstatSync` `{bigint:true}`
  BigInt fields plus ns fields (test 175).
- readline interfaces are async iterable;
  `readline/promises` question() returns a Promise
  (test 176).
- `Readable.from` preserves object chunks in object mode
  (test 177).
- `import.meta.resolve` for builtins, relative specifiers
  and scheme URLs; missing bare package throws
  ERR_MODULE_NOT_FOUND (tests/modules/178-import-meta-resolve).
  Honest limit: bare package resolution beyond builtins is
  not implemented there.
- Headers/Request/Response undici error wording, body-used
  errors (test 179).
- fetch invalid-URL wording with cause; network failure
  cause carries the host error message (test 180).
- CompressionStream enum error and getRandomValues quota
  wording (test 181).
- `process.emitWarning` default name Warning, type/code,
  next-tick warning event; `performance.
  eventLoopUtilization` shape. Honest limit: no host loop
  accounting, idle is reported as 0 (test 182).

## 0.7.0 — 2026-12-25

25 WPT/Test262 rounds (tests 133-157), most-used first,
differential vs Node.

- Array index descriptors: accessor/non-writable/
  non-enumerable/non-configurable indices, define past end,
  length shrink over named indices, freeze/seal, methods
  seeing getters, TypedArray define validation (test 133).
- Array species: subclass results for slice/concat/filter/
  map/splice/flat/flatMap, Symbol.species overrides,
  Array.of/from constructor `this`; toSorted/toReversed/
  with/toSpliced stay plain Array (test 134).
- Promise species/subclass: resolve/reject/then/catch/
  finally/combinators/withResolvers/try return subclass
  instances, species overrides and throwing getters
  (test 135).
- Map/Set/WeakMap/WeakSet constructor adder: subclass
  set/add overrides called during construction, iterator
  closing on adder throw (test 136).
- Rest parameter patterns (array/object/nested, arrows,
  methods, generators, async, classes) and accessor arity
  early errors (test 137).
- Function.prototype callable, call/apply/bind validation,
  wrapper prototypes for Boolean/Number/String (test 138).
- String.prototype.localeCompare options: numeric,
  sensitivity, caseFirst, ignorePunctuation, enum
  validation. No Intl object (test 139).
- RegExp non-Unicode escapes: \u{...} is a quantifier
  without u/v, identity/octal/control escapes (test 140).
- RegExp v flag \q{...} string literals in unicodeSets
  classes, set operations, negated-class SyntaxError
  (test 141).
- SubtleCrypto symmetric operations: HMAC and
  AES-GCM/CBC/CTR/KW generate/import/export (raw/JWK),
  sign/verify, encrypt/decrypt, PBKDF2/HKDF deriveBits/
  deriveKey, wrapKey/unwrapKey. Asymmetric algorithms
  remain NotSupportedError (test 142).
- WebSocket client over ws:// (handshake, frames,
  fragmentation, ping/pong, close). Honest limit: wss://
  has no TLS client yet and fails async with close 1006
  (test 143).
- Node http server loopback via host serve ops, fetch and
  http.get clients. https server remains a stub (test 144).
- Node net TCP server/client over new host TCP ops
  9091-9095, BlockList/SocketAddress basics (test 145).
- Node child_process spawn/exec/execFile/fork and sync
  variants over host spawn ops. Honest limit: fork has no
  IPC channel (test 146).
- navigator.locks (exclusive/shared/ifAvailable/steal/
  abort/query) and scheduler.postTask/yield priorities.
  Node 24 has no global scheduler; tok-js follows WPT
  (test 147).
- PerformanceObserver over mark/measure, buffered delivery
  with type, takeRecords/disconnect, perf_hooks wiring and
  monitorEventLoopDelay shape. Only mark/measure entries
  are produced (test 148).
- URLPattern search/hash group capture, component
  normalization, invalid-pattern validation with
  ERR_INVALID_URL_PATTERN (test 149).
- Node vm createContext/runInContext/runInNewContext/
  isContext and Script. Honest limit: no separate realm,
  intrinsics are shared and only scanned sandbox names are
  bound (test 150).
- Node node:test basic runner: test/describe/it/hooks/
  skip/todo/mock, TAP reporter. Honest limit: run() file
  runner is not implemented (test 151).
- url.domainToASCII/domainToUnicode and real punycode
  module (encode/decode/toASCII/toUnicode/ucs2) (test 152).
- process.loadEnvFile/getBuiltinModule/source-maps flags/
  allowedNodeEnvironmentFlags, util.parseArgs/getCallSites
  (test 153).
- Callable stream/module exports, events.captureRejections,
  events.on async iterator, errorMonitor (test 154).
- Node crypto createCipheriv/createDecipheriv AES-GCM/
  CBC/CTR sharing the SubtleCrypto AES core,
  generateKeySync KeyObjects, scrypt/scryptSync via host
  libcrypto with pure-JS fallback (test 155).
- Error-message exactness: Object.fromEntries entry,
  structuredClone, delete unqualified identifier,
  destructuring null/undefined, call/apply non-function,
  Response/Request clone (test 156).
- Async ordering: process.nextTick before promise
  microtasks (including nextTick queued inside a
  microtask), queueMicrotask, Blob/Response body reads,
  events.once, fetch data URL, subtle digest,
  setImmediate, timers (test 157).

## 0.6.0 — 2026-12-24

25 WPT/Test262 rounds (tests 108-132), most-used first.

- RegExp ignoreCase Canonicalize: Unicode simple case
  folding under u/v (Kelvin sign, long s, Angstrom, final
  sigma, micro sign, sharp s, Greek/Cyrillic fold
  exceptions) and the non-Unicode uppercase rule without u
  (Kelvin/long-s/sharp-s do not fold; e-acute/Greek/Cyrillic
  do). Non-ASCII literals and classes are code-point atoms
  now (classes store code-point ranges, negated classes and
  \D/\W/\S complements span the full range), backreferences
  compare code point by code point, \w/\b gain Kelvin/long-s
  under iu, dot excludes U+2028/U+2029 and consumes a code
  point under u/v, search steps by code point. Honest
  limits: astral literal/class quantifiers in non-u mode
  repeat the whole code point (Node repeats the low
  surrogate), and V8's modifier-group quirk
  (/(?i:\u212A)/u not matching "k") is not replicated --
  spec folding applies (test 108).
- Date toString/toTimeString long zone name:
  "GMT-0700 (Mountain Standard Time)" from the host zone
  name (TZ env, else /etc/localtime) via a common-zone
  standard/daylight table keyed by tm_isdst; unknown/POSIX
  zones fall back to Node's (GMT+HH:MM) form. Verified
  byte-identical to Node in ~100 zones, winter and summer
  (test 109).
- StringToNumber strict grammar: unsigned 0b/0o/0x integers
  (exact rounding, like parseInt), full StrWhiteSpace
  trimming (NBSP/BOM/Zs/line terminators), decimal shape
  validated (signed hex, "1e", ".e3", "1_000", trailing junk
  and bare sign/dot are NaN; "Infinity" must be exact)
  (test 110).
- Date.parse fallback for common non-ISO formats: RFC 2822,
  Date.toString round-trip (incl. parenthesised zone name),
  MM/DD/YYYY and YYYY/MM/DD (two-digit-year pivot at 50),
  month names in any order, AM/PM, GMT/UTC and US zone
  abbreviations, +-HHMM/+-HH:MM offsets; ISO still wins
  first, unknown words stay NaN (V8's substring month scan
  not replicated) (test 111).

- RegExp \s is the full Unicode White_Space-minus-NEL-plus-
  BOM set (NBSP, Ogham space mark, U+2000-U+200A, LS/PS,
  NNBSP, MMSP, ideographic space, U+FEFF; U+0085/U+180E are
  not \s), and \p{White_Space} differs at exactly U+0085
  (in) and U+FEFF (out). Class set-union merge no longer
  loses the outer class tail ([\w,]/[\s,]/[\d\s] fixed),
  multiline ^/$ recognise U+2028/U+2029, lastIndex is a
  UTF-16 unit index (empty-match advance included), split/
  replace step by code point, and dot consumes a BMP code
  point with or without u/v. Honest limit: astral text in
  non-u/v mode is whole-code-point, not surrogate halves
  (test 112).
- String.prototype.localeCompare beyond Latin-1: sign-only
  ICU root/en-like multi-level collation -- primary base
  letters via canonical decomposition (Latin Extended,
  Vietnamese, Greek, Cyrillic incl. extra letters, Hebrew
  finals, Arabic hamza forms, Armenian/Georgian/Cherokee
  case, kana), secondary accents in ICU order plus stroke/
  ligature variants, tertiary case/form (fullwidth/circled),
  punctuation < digits < letters, script order for common
  scripts. Canonically equivalent strings compare 0. No
  Intl: locale/options ignored, no locale-specific rules
  (Swedish, numeric collation), Han is code-point order,
  Thai/Indic internal and unlisted scripts approximate
  (test 113).
- Date local-time DST transitions: spring-forward gap wall
  times shift forward by the gap (02:30 -> 03:30 daylight,
  was 01:30 standard in western zones) and fall-back
  ambiguous wall times pick the earlier instant in both
  hemispheres, via candidate-offset validation in
  makeMsLocal (constructor, setters, local parse). Verified
  byte-identical to Node in 12 zones incl. 30/45-minute DST
  and the Apia date-line skip; ~40 more common zone long
  names added (test 114).
- ArrayBuffer detached wording + resizable views: V8
  "Cannot perform ... on a detached ArrayBuffer" messages
  and validation order across ArrayBuffer slice/resize/
  transfer/transferToFixedLength (transfer preserves
  resizability, resize incompatible-receiver wording),
  %TypedArray% methods/iterators (subarray excepted),
  DataView constructor/get/set/getters, and constructors;
  length-tracking views follow resizable shrink/grow and
  fixed views out of bounds after shrink report length/
  byteLength/byteOffset 0 and throw the detached wording.
  structuredClone detached/transfer-list DataCloneError
  wording, Blob/File part messages, TextDecoder/body/
  digest/Buffer.from(view) reading detached as empty while
  Buffer.from(buffer) throws Construct (test 115).
- Sloppy-mode `this` binding (OrdinaryCallBindThis):
  null/undefined substitute globalThis, primitives box to a
  fresh wrapper, in plain/call/apply/bind/Reflect calls,
  getters/setters, callback thisArgs, generators and async
  functions; strict functions and arrows keep/capture the
  exact value. globalThis[Symbol.toStringTag] is "global"
  (configurable, embedders may redefine) (test 116).
- Generic Array.prototype receivers: Array/String same-named
  methods are distinct function objects (slice/indexOf/
  lastIndexOf/includes/concat/at/toString), generic methods
  work on string/array-like/primitive receivers (boxed once,
  callback third argument is the wrapper), mutating methods
  on strings throw the String-exotic read-only wording,
  concat honours Symbol.isConcatSpreadable, and
  Array.prototype.toString delegates to the receiver's join
  (TypedArray detached wording preserved). String wrapper
  exotic own properties: indices enumerable, length not,
  both read-only/non-configurable in keys/descriptors/
  spread/assign (test 117).
- Generic String receivers + brand checks: every
  String.prototype method throws "called on null or
  undefined" (trimLeft/trimRight alias names), the string
  iterator ToStrings any receiver, String/Number/Boolean/
  Function toString and String/Number/Boolean valueOf are
  distinct functions with brand errors (Number wrapper
  radix works), Object.prototype.valueOf ToObjects.
  Map/Set/WeakMap/WeakSet/Array keys/values/entries/
  forEach/has/delete/clear/get/set/add are distinct
  functions with exact-brand incompatible-receiver wording
  (receiver described V8-style, proxies as their target);
  RegExp exec/test and Promise then/catch/finally wording
  likewise (test 118).
- node:crypto hashes: createHash/createHmac for md5, sha1,
  sha224, sha256, sha384, sha512, sha512-224, sha512-256
  (Transform streams, update/digest/copy for Hash, no copy
  for Hmac, finalized errors), pbkdf2/pbkdf2Sync and
  hkdf/hkdfSync, honest getHashes list. Honest limits:
  ripemd160 and the rest of OpenSSL's list are not
  implemented, ciphers/sign/verify/key generation/scrypt
  stay stubs (test 119).
- Console inspect Node defaults, in both the engine
  inspect (console.log) and the prelude inspect
  (console.dir, util.format/inspect): depth-2 truncation
  with [Object]/[Array]/[Map]/[Set]/[Promise] labels,
  circular <ref *N>/[Circular *N] via a print-order
  pre-scan, constructor prefixes (Foo { x: 1 }, Map/Set
  subclass forms), [class Foo]/[Function (anonymous)],
  Node quote choice and $-key quoting, %s depth-0 with
  custom-toString/BigInt/-0 handling, %o showHidden +
  depth-null vs %O depth-2, dir/util.inspect depth
  options. Honest limits: no breakLength wrapping, no
  maxArrayLength/maxStringLength, Error inspect has no
  stack (test 120).
- TextDecoder/TextEncoder Node shape: WHATWG maximal-
  subpart U+FFFD replacement in UTF-8 decoding (shared
  by fetch/fs/Buffer paths), UTF-16 lone surrogates as
  U+FFFD with streaming lead-surrogate/odd-byte holds,
  label wording with the label as given (replacement
  labels report "replacement"), options/decode-argument/
  brand/no-new wording, enumerable prototype members in
  Node order with Node function names, length 0. Honest
  limit: encodings beyond utf-8/utf-16le/utf-16be/
  windows-1252 (shift_jis, gbk, iso-8859-2, ...) throw
  RangeError (test 121).
- Proxy trap invariants: V8 wording for has/
  deleteProperty on non-extensible targets, set on a
  non-configurable accessor without a setter, get on a
  non-configurable accessor without a getter,
  getOwnPropertyDescriptor/defineProperty descriptor
  compatibility against non-configurable target
  properties (kind/enumerable/writable/value/get/set,
  incl. V8's double-space defineProperty messages),
  ownKeys extra-keys vs missing-key, construct
  non-object result value and non-constructor target.
  Source-name-dependent messages (non-callable apply
  trap) are not replicated (test 122).
- Timer callback receivers: setTimeout/setInterval
  callbacks run with the Timeout handle as `this`,
  setImmediate with the Immediate handle; Node callback-
  argument wording (shared Received-tail formatting),
  Timeout valueOf/Symbol.toPrimitive/prototype shape,
  refresh reschedules after firing but not after clear.
  Event-loop ordering between immediates/timers/nextTick
  and Timeout internal-field inspect stay as they were
  (test 123).
- Function.prototype.toString returns the verbatim source
  slice for user functions, arrows, methods/accessors
  (object and class, async/generator, private/static;
  static methods exclude the `static` keyword as Node
  does) and whole class text for classes; eval-created
  functions keep their eval source, new Function uses the
  Node anonymous form, bound/builtin/prelude functions stay
  [native code]. Honest limit: source spans are capped at
  262144 token/node indices per parse to protect arena
  headroom, past which functions keep the native form
  (test 124).
- URL percent-encoding preservation and WHATWG encode
  sets: existing %XX triplets (and bare %/invalid %zz)
  survive verbatim in path/query/hash/userinfo/opaque
  paths instead of decoding (%2F no longer becomes a path
  separator) or double-encoding; per-component encode sets
  match WHATWG (path keeps |[]'+, hash keeps {}|^?#,
  opaque paths keep space/<>, special-scheme query encodes
  the apostrophe) (test 125).
- URL host parsing: special schemes get domain-to-ASCII
  (punycode IDNA labels, fullwidth and ideographic-dot
  mapping, soft-hyphen removal, Unicode lowercase, NFC),
  IPv4 in short/octal/hex forms with ends-in-a-number
  failure, and canonical IPv6 with longest-zero-run
  compression; forbidden host code points fail,
  non-special hosts are opaque (%XX kept), host/hostname
  setters validate and no-op on bad input keeping the old
  port when the new one is absent/empty/invalid, and
  special-scheme slash handling matches (https:///a,
  http:path against a same-scheme base, file drive paths).
  Honest limit: UTS46 is approximate, no bidi/joiner
  context checks (test 126).
- Error inspect: console.log and util.inspect print the
  stack verbatim (subclass header rewritten to the
  constructor name), own enumerable props plus
  non-enumerable [cause]/[errors] in a trailing block,
  and a multiline Error forces multiline parents
  (object/array/Map/Set/Promise); a bare Error shows its
  stack at any depth, one with printable props counts as
  an object for the depth limit. InstallErrorCause now
  installs cause even when undefined, in subclasses and
  AggregateError too. Sparse-array inspect no longer walks
  virtual holes (new Array(2^32-1) prints instantly).
  Honest limits: no breakLength wrapping, stack text is
  captured at construction so later name/message edits do
  not rewrite its header (test 127).

- assert failure messages: Node +/- diffs with sorted keys
  for deepStrictEqual/strictEqual (nested, extra/missing,
  Map/Set/TypedArray/Buffer, getters, symbol keys, circular),
  same-structure and reference-equal headers, custom-message
  diff append, match/throws/rejects validation wording
  (constructor, RegExp, object Comparison, validation
  function), ifError/fail, AssertionError generatedMessage,
  loose deepEqual and a real assert/strict module;
  deepStrictEqual now checks prototypes, symbol keys, Error
  name/message, ArrayBuffer/DataView contents, unordered
  Map/Set deep entries and circular pairs. Honest limit:
  assert.ok() without a message shows the value, not the
  caller's source expression (no stack locations) (test 128).
- util.inspect options: maxArrayLength/maxStringLength
  truncation (arrays, TypedArrays, Map/Set), sorted keys,
  colors, getters, numericSeparator, breakLength wrapping
  with array column grouping, compact true/false,
  WeakMap/WeakSet/ArrayBuffer/DataView shapes,
  inspect.colors/styles/defaultOptions, customInspect,
  formatWithOptions honouring options, %d/%i BigInt, and
  Array.prototype.sort(undefined) no longer throws (engine).
  Honest limits: engine console.log inspect still prints
  long values on one line; grouping column count is
  approximated for exotic entry shapes (test 129).
- console.table Node shape: Unicode box borders, (index)
  and (iteration index)/Key columns, Values column for
  primitive rows (mixed rows get key columns plus Values),
  quoted strings, missing cells blank vs explicit
  undefined, columns filter (test 130).
- Buffer validation: alloc size type/range wording, from()
  first-argument wording, concat list/list[i]/length types,
  write integer value ranges (was silently wrapping),
  byteLength argument range, compare buf1/buf2 and indexOf
  value types, swap ERR_INVALID_BUFFER_SIZE, byteLength
  unknown-encoding utf8 fallback, poolSize 65536,
  buffer.transcode (test 131).
- fs/module/URL error wording: strerror text in fs errors
  (ENOENT: no such file or directory, open '...'),
  readFile on a directory is EISDIR read, writeFile errors
  report open, numeric fd paths for readFileSync, require
  stack names the requiring file, unknown node: builtin
  ERR_UNKNOWN_BUILTIN_MODULE, Invalid URL carries
  ERR_INVALID_URL, querystring unescape keeps + literal
  (parse converts it) with lenient percent-decoding,
  URLSearchParams stringifies non-object initializers,
  atob/btoa Node "Invalid character" message,
  EventEmitter symbol eventNames and ERR_UNHANDLED_ERROR
  (test 132).

## 0.5.0 — 2026-12-24

55 WPT/Test262 rounds (tests 53-107), most-used first, Erin authorized push at 55.

- Object.groupBy / Map.groupBy, Array.prototype.with /
  toSpliced, prototype.constructor + builtin lengths,
  Number toFixed/toExponential/toPrecision (tests 53-56).
- Array.of, Array.prototype.copyWithin / toLocaleString,
  Object/Number toLocaleString (test 57).
- Object.prototype.isPrototypeOf / __defineGetter__ /
  __defineSetter__ / __lookupGetter__ / __lookupSetter__
  (test 58).
- Error.prototype.toString, String.prototype.localeCompare
  (sign only, no Intl), trimLeft/trimRight aliases (test 59).
- Map/Set/Promise/Date/RegExp prototype methods
  non-enumerable (test 60).
- WeakMap/WeakSet/Generator/AsyncGenerator/Iterator
  prototype methods non-enumerable (test 61).
- Date toLocaleString/toLocaleDateString/
  toLocaleTimeString (en-US, options subset, timeZone UTC)
  + toUTCString/toGMTString (test 62).
- RegExp.prototype source/flags/flag accessors, Map/Set
  size accessor, Array/String prototype length (test 63);
  Proxy/Reflect array-length precedence fix.
- String toLocaleUpperCase/toLocaleLowerCase (Turkic,
  final sigma, dotted I), BigInt toLocaleString (test 64).
- TypedArray BYTES_PER_ELEMENT/prototype locked
  non-enumerable, from/of on %TypedArray% base (test 65).
- Math.f16round (test 66).
- RegExp.prototype.compile + Annex B legacy statics
  input/lastMatch/lastParen/left/rightContext/$1-$9 and
  aliases, updated on exec (test 67).
- Function.prototype length/name + arguments/caller
  thrower, Array.fromAsync Node error messages (test 68).
- Annex B escape/unescape + String HTML wrappers
  anchor/big/blink/bold/fixed/fontcolor/fontsize/italics/
  link/small/strike/sub/sup (test 69).
- JSON.rawJSON/isRawJSON: frozen null-proto brand object,
  verbatim stringify, strict primitive grammar (test 70).
- Float16Array + DataView getFloat16/setFloat16 (prelude
  typed-array kind, size-2 IEEE-754); DataView get/set
  lengths fixed to Node 1/2 (test 71).
- SuppressedError(error, suppressed, message), proto chain
  to Error.prototype, Error.isError brand (test 72).
- Error.prepareStackTrace (default formatter, custom hooks
  with CallSite-shaped frames, eager) + stackTraceLimit own
  property; NativeError/Aggregate/Suppressed constructor
  [[Prototype]] === Error with inherited statics; user
  assignment/delete/defineProperty of own properties on
  builtin functions (polyfill pattern) with Node own-key
  order (test 73).
- JSON.rawJSON SyntaxError wording matches V8 classes
  (parser messages, bad escape/unicode/control, generic
  Invalid value for trailing junk) (test 74).
- Shortest round-trip number printing: +-1 candidate search
  fixes printf misses (2^-24, Float16 subnormals); 3000-case
  random-double fuzz identical to Node (test 75).
- %GeneratorFunction% / %AsyncFunction% /
  %AsyncGeneratorFunction% intrinsics: identity, prototype
  chains, own names/descriptors, callable constructors;
  generator fn.prototype own object, no own constructor
  (test 76).

- Symbol.species getters on Array/Promise/Map/Set/RegExp
  (native) + ArrayBuffer/%TypedArray% (prelude), inherited
  by subclasses; Function.prototype[Symbol.hasInstance]
  (OrdinaryHasInstance: bound-target recursion, non-object
  prototype throw with Node wording) -- every instanceof
  now routes through it (test 77).
- Math/JSON Symbol.toStringTag; removed wrong own
  toStringTag from Array/String/Number/Boolean prototypes
  and per-TypedArray prototypes (base accessor answers);
  prototype objects themselves keep builtin tags;
  Array.prototype[Symbol.unscopables] null-proto object
  (test 78).
- Date.prototype[Symbol.toPrimitive]: hint validation
  (Invalid hint wording), incompatible-receiver throw,
  OrdinaryToPrimitive default=string (test 79).
- JSON.parse strict grammar + V8 SyntaxError wording with
  position/line/column (expected property/colon/comma,
  unexpected token/non-whitespace, string/number/literal
  errors); previously lax (true/false/null/numbers/escapes
  unchecked, generic message) (test 80).
- Bound functions: length/name from target (getters run),
  bound construct/instanceof/Reflect.construct newTarget,
  custom @@hasInstance through bind; function ownKeys order
  (length/name/arguments/caller/prototype), prototype only
  where Node has it (not arrow/method/async/bound), sloppy
  arguments/caller own null props, class call without new
  throws, builtin non-constructors throw, delete/redefine
  function length/name (test 81).
- RegExp.prototype[@@match/matchAll/replace/search/split]
  + String.prototype symbol delegation (custom methods on
  the argument are called; matchAll flags check, replaceAll
  non-global check), IsRegExp guard on
  startsWith/endsWith/includes (test 82).
- arguments object: not an Array, [object Arguments],
  callee (strict thrower), Symbol.iterator ===
  Array.prototype.values, mapped sloppy aliasing with
  params (delete/defineProperty writable:false/freeze
  unmap, seal keeps), strict/default/destructured/rest
  unmapped; generic Array.prototype methods over
  array-likes incl. arguments (test 83).
- parseInt radix ToInt32 + range validation, Unicode
  whitespace, exact big-integer rounding (ties to even),
  -0; parseFloat Unicode whitespace + exact Infinity word
  (test 84).

- Number.isFinite/isNaN are distinct non-coercing functions
  (were the coercing globals) (test 85).
- Standard global properties writable/non-enumerable/
  configurable; undefined/NaN/Infinity locked (attr 0):
  delete/assign/defineProperty behave per spec, sloppy
  delete of a declared binding is false and of a global
  binding deletes iff configurable (test 86).
- Cyclic prototype chains throw TypeError "Cyclic __proto__
  value" via Object.setPrototypeOf and the __proto__ setter
  (incl. frozen "#<Object> is not extensible"); Reflect
  returns false; null-proto __proto__ assignment is an
  ordinary own property (test 87).
- for-in re-checks key existence per visit: keys deleted
  before being visited are skipped, keys made
  non-enumerable after start still visited (test 88).
- const assignment throws TypeError (assign/compound/inc/
  logical/destructuring/for-of/for-in/captured/eval/import);
  named function expression and class inner names are
  immutable bindings (strict throw, sloppy ignore); postfix
  ++/-- returns ToNumeric(old) with valueOf run once
  (test 89).
- Function length counts parameters before the first
  default/rest; name inference for variable/assignment/
  parameter-default/destructuring-default/object-property
  anonymous functions and classes, computed property and
  class method/accessor names incl. symbols (test 90).
- Early syntax errors: ?? mixed with &&/|| without parens,
  unary (incl. folded negative literal and await) before **,
  duplicate parameters (arrow/method/strict/non-simple;
  sloppy simple duplicates legal, last wins), legacy octal
  literals (010 = 8, 08 = 8) rejected in strict/module/
  class contexts, illegal 'use strict' with non-simple
  parameters (test 91).
- Parameter scope: defaults cannot see body let/var/
  function declarations (outer bindings win), later/self
  parameter references from defaults are TDZ, pattern
  bindings pre-declared TDZ; lexical duplicate declarations
  (let/const/class vs let/var/function/parameter/catch)
  are SyntaxErrors (test 92). Honest limits: nested-var vs
  outer lexical conflicts and arrow parameter-default octal
  under a strict body directive are not yet checked.
- Reserved words as binding names: always-reserved + enum
  rejected everywhere, strict-reserved (let/static/yield/
  implements/interface/package/private/protected/public)
  and eval/arguments rejected in strict code (incl. function
  name/params under a body directive, class names), let
  never lexically bound; sloppy `var let` / `let = 1` /
  `let + 1` work as identifier uses. Invalid assignment /
  increment targets are catchable SyntaxErrors (was die()
  exiting the process) (test 93).
- TDZ errors name the binding (Cannot access 'x' before
  initialization); throwErrId errors get the right prototype
  (name parsed from a formatted string was not interned, so
  e.g. 'in'/instanceof/defineProperty TypeErrors had
  Error.prototype and failed instanceof TypeError);
  strict-set failures distinguish getter-only / add-to-
  non-extensible / read-only / primitive receivers with V8
  wording; JSON circular errors carry the constructor/path
  detail; object destructuring of null/undefined uses V8
  wording (test 94).
- Duplicate __proto__ fields in object literals, missing
  const initializer, lexical declarations in single-
  statement contexts (if/else/while/do/for/label bodies),
  strict function declaration in single-statement context,
  label/break/continue error wording (test 95).
- String repeat/padStart/padEnd past the string-builder cap
  throw RangeError Invalid string length immediately (was
  looping billions of times); repeat count wording includes
  the value (test 96).
- Uint8ClampedArray conversion rounds half to even
  (0.5->0, 2.5->2, 254.5->254; was Math.round half-up);
  default TypedArray sort is the spec total order (NaN
  last, -0 before +0 -- a plain a<b comparator left NaN
  in place and the array unsorted); sort compareFn error
  wording matches Node (test 97).
- RegExp modifier groups (?ims-ims:...) (ES2025): leaf
  atoms carry effective i/m/s bits, nested add/subtract,
  classes/dot/anchors/backrefs/repeat fast path and the
  search prefilters honour them; repeated flag / multiple
  dashes / invalid flag group wording matches V8. The
  pattern-global flags property is unchanged (test 98).
- Duplicate named capture groups in disjoint alternatives
  (ES2025): alt-branch signatures per group, groups object
  and indices keep the participating capture, \k<name>
  matches whichever disjoint capture participated, replace
  $<name> skips non-participating duplicates. Honest
  limit: the obscure third mutually-compatible occurrence
  rule is approximated (pairwise rule + triple guard)
  (test 99).
- Lexical Unicode: NBSP/BOM/Zs/U+2028/U+2029/VT/FF are
  whitespace (were identifier bytes); identifiers and
  private names validate ID_Start/ID_Continue (emoji,
  symbols and combining-first names are SyntaxErrors,
  incl. \u escapes); numeric separators must sit between
  radix digits (1__0, 1000_, 0x_FF, 1e_10 rejected with
  V8 wording); octal and \8/\9 string escapes are strict
  SyntaxErrors (script/function/class/param-default/key
  positions; \0 stays legal); super outside a method is
  a SyntaxError (test 100).

- Compiler helpers locked: __tokRest/__tokIter*/__tokPriv
  and friends are non-writable, non-enumerable,
  non-configurable globals, and generated helper loads
  bypass user bindings of the same name (let/param
  shadowing cannot hijack destructuring, iteration,
  classes or templates). Prelude/node host entry points
  (__tokLoopStep, __tokNodeBuiltin, ...) locked the same
  way; host bridges (__tokHost/__tokWasm/__tokBytes) are
  still captured and deleted by the prelude before user
  code runs (test 101).
- Array.prototype.flat depth is ToIntegerOrInfinity
  (0/negative/NaN flatten nothing, Infinity unbounded
  with a RangeError recursion guard on cycles; the fast
  path ignored depth entirely) and flatMap flattens
  exactly one level (was two). Both generic over
  array-likes, null/undefined receiver throws
  "Cannot convert undefined or null to object"
  (test 102).
- Non-writable Array length enforced: creating an index
  at/past it fails on 'length', push/pop/shift/unshift/
  splice run in spec [[Set]]/[[Delete]] order (partial
  mutation, then the length set throws), zero-arg
  push/unshift/splice and empty pop/shift throw too;
  strict length/index messages name '[object Array]'
  (test 103).
- Full Unicode 17 case mappings: toUpperCase/toLowerCase
  (and locale variants) cover every script plus
  ligatures and multi-char mappings (ff-ligature -> FF,
  Armenian ligatures, Greek ypogegrammeni, ...), via
  packed delta-range tables generated from Node/ICU;
  exhaustive differential over all 3036 mapped code
  points matches Node. Final-sigma and Turkic handling
  kept (test 104). Honest limit: localeCompare folding
  is still Latin-1 only, no Intl.
- Array constructor length validation: a single numeric
  argument must be a valid uint32 length, else RangeError
  "Invalid array length" (-1/1.5/NaN/Infinity/2^32 were
  truncated or trapped); 2^32-1 is valid. Length growth is
  now virtual (oELen may exceed the physical element
  region, slots past it are holes), so huge sparse arrays
  answer length/holes/keys/pop/inspect without allocating
  billions of slots; the length setter and defineProperty
  share it. Honest limits: whole-array operations over a
  huge sparse array (reverse/fill/join/map/...) still
  iterate or materialise the length, and pushing at
  near-max length fails OOM instead of storing the
  10-digit index (test 105).
- Uint8Array base64/hex completed (TC39 stage 4):
  fromBase64 double-decoded (atob output fed back into the
  byte decoder) and threw on every input; now a spec
  FromBase64/FromHex pair -- ASCII whitespace skipped,
  alphabet base64/base64url, omitPadding, lastChunkHandling
  loose/strict (padding + zero overflow bits)/
  stop-before-partial, SyntaxError on invalid input,
  TypeError on non-string input or bad options, and
  setFromBase64/setFromHex added ({read, written}, capacity
  stops at a chunk boundary, bytes before an error are
  written before the throw). toBase64/toHex validate the
  Uint8Array brand (not Int8/Clamped) and detached/shrunk
  views; all six get spec name/length, non-enumerable.
  Node 24 lacks the family, so test 106 asserts internally
  and prints one identical line either way.
- Tagged template identity is per call site
  (GetTemplateObject): the frozen cooked array + frozen .raw
  are cached by a parse-time site id, so re-evaluations of
  one site (loop/recursion/substitution changes) share the
  identical object while distinct sites -- and recompiles of
  the same source via eval/Function -- get distinct objects
  even with identical text. Was cached by cooked+raw
  content, so distinct sites shared, breaking
  styled-components/emotion-style identity caches. Site id
  counter resets/snapshots together with the template cache,
  so ids never collide across realms (test 107).

## 0.4.5 — 2026-12-24

- Array.prototype.keys/values/entries generic over array-likes
  (Bing assigns Array.prototype.values onto NodeList.prototype;
  test 51).
- Global `var` hoisting: bindings instantiated as undefined on
  the global object before a script runs (Bing `var BM = BM || {}`;
  test 52). Microsoft/Bing round in Pluto.

## 0.4.4 — 2026-12-23

- Error.stack V8 frame shape `at name (<anonymous>:1:1)`
  (placeholder location; no per-pc position in bytecode).
  Pluto iframe realm round.

## 0.4.3 — 2026-12-23

- Function.prototype.toString on natives returns
  `[native code]` (was `[tok-js code]` fingerprint).

## 0.4.2 — 2026-12-23

- Google apps grid in tok-js (Pluto): Symbol.dispose /
  asyncDispose well-known symbols (test 47); Number.*
  constants MAX_VALUE/MIN_VALUE/EPSILON/MAX_SAFE_INTEGER/
  MIN_SAFE_INTEGER/POSITIVE_INFINITY/NEGATIVE_INFINITY/NaN
  (test 48); String.prototype.substr (test 49);
  Object.is SameValue (test 50); CAP_CODE 1048576 ->
  2097152 (Google xjs+og cumulative bytecode deopted
  mid-document, losing gbar). Erin approved push 2026-12-23.

## 0.4.1 — 2026-12-23

- Google/Reddit rounds: CAP_TOK/CAP_AST 524288 -> 1048576
  (Google xjs bundle no longer deopts mid-document);
  `'prototype' in Array` no longer throws for builtins
  (test 44); spread of a member expression
  `[...this.queue]` no longer traps (test 45); nested
  async functions no longer clobber the coroutine outcome
  and re-run module bodies (test 46). Erin approved push
  2026-12-23.

## 0.4.0 — 2026-12-22

- Private-member compile bug (X startup-vendor blank page,
  renderer died "internal: bad expression"): `this.#a.promise`
  took the `a[b].c` fast path, which compiled the hidden var
  name id packed in the private node's nC as a computed-index
  AST node -- stale-AST garbage bytecode or a die. Private
  field/getter/static callees (`this.#f()`, `this.#m?.()`)
  fell into the same computed-member branch. ASI private
  fields after a field without a semicolon were never
  registered by the class pre-scan (prev-token boundary
  list), trapping on `pPrivVar[-1]`; the pre-scan now treats
  a class-body `#name` as a declaration unless it is a use
  (`obj.#name`, `#name in obj`). Stale `astDone` marks from
  eval/Function compiles (astN restored to the outer count)
  could skip hoisted declarations in the next compile; the
  whole table is cleared on compiler reset. Test
  `tests/43-private-member.js`.
- Table-cap audit: silent drops / unchecked writes now clean
  pool-cap SyntaxErrors or raised tables -- private names
  512 -> 4096, captures 256 -> 4096 (reserve is the actual
  count, not a fixed slice per nesting level), closure ctx
  256 -> 1024, loop/finally/label/parse-ctx tables
  256 -> 4096, template nesting 64 -> 1024, switch cases
  256 -> 16384, compiler name/patch/upvalue tables
  32768 -> 131072, CAP_CODE 524288 -> 1048576 and CAP_FN
  16384 -> 32768 (X vendor + prelude exceeded both; Pluto
  arena 320 -> 384 MiB funds the pools, BSS lazy-paged).
  X startup-vendor now compiles and links in tok-js (fails
  only on its missing sibling chunk export in isolation).

- Binary Unicode properties `\p{...}`: Sentence_Terminal
  (X chunk c9312 died "Invalid property name"),
  Terminal_Punctuation, Emoji family, Extended_Pictographic,
  Regional_Indicator, Grapheme_Extend/Base, Math, Hex_Digit,
  ASCII_Hex_Digit, Join_Control, Dash, Diacritic, Extender,
  Ideographic, Quotation_Mark, Radical, Soft_Dotted,
  Unified_Ideograph, Variation_Selector, Pattern_Syntax,
  Pattern_White_Space, Case_Ignorable, Cased, Bidi_Control,
  Deprecated, Noncharacter_Code_Point, IDS_Binary/Trinary_
  Operator, with spec aliases (STerm, Term, EPres, ...).
  Ranges generated by enumerating Node's RegExp. Test
  `tests/42-regex-binary-props.js`.
- Optional-chain patch table was 1024 entries unchecked: a
  >1024-link `?.` chain trapped index-out-of-bounds. Now
  32768 with a clean pool-cap error past that; regression
  in `tests/37-optional-chain.js`. A discarded compile
  (pool cap already set) no longer die()s on dummy AST
  nodes in compileExpr/compileStmt.
- Corpus round 2026-12-22 (DDG/X/mozilla/Reddit, real tok-js):
  literal NUL in template/string literals no longer reads as
  EOF (X vendor bundle cache keys; it died "unterminated
  template literal"), `a?.5:b` lexes as a conditional (X
  `opacity?.001:t`), builtin functions work as prototypes
  (`Object.create(RegExp)`, mozilla.org blocker) via cached
  kind-18 wrapper objects, and CAP_TOK/CAP_AST double to
  524288 with the BSS arena at 448 MiB (X vendor is ~505k
  tokens; arena pages are lazy). Differential tests
  `tests/39-builtin-proto.js`, `tests/41-regex-unicode-prop.js`.
- Unicode property escapes `\p{...}`/`\P{...}` (u and v
  flags): general categories + long names, Alphabetic,
  White_Space, ASCII, Any, Assigned,
  Default_Ignorable_Code_Point, ID/XID_Start/Continue,
  Uppercase/Lowercase, and `gc=`/`Script=`/`sc=`/
  `Script_Extensions=`/`scx=` for common scripts (packed
  base36 range tables generated from Python unicodedata;
  script ranges are block approximations). Works standalone
  and inside classes incl. negation. v flag: unicodeSets,
  nested classes, `&&` intersection and `--` difference set
  expressions (a permissive superset: range/set operands
  need not be nested); `\q{...}` string sets unsupported.
- ES2025 Set methods (union/intersection/difference/
  symmetricDifference/isSubsetOf/isSupersetOf/isDisjointFrom,
  Set-like `{size,has,keys}` arguments), `Promise.withResolvers`,
  `Promise.try`, `Object.groupBy`/`Map.groupBy`,
  `RegExp.escape`. Differential test
  `tests/40-set-methods.js`.
- Identifier unicode escapes (`\u0061bc`, `\u{61}bc`,
  private names, property names).

- `Error.stack` implemented (was `undefined`, the DDG/X/Reddit
  blank-page blocker): captured eagerly at creation as an own
  non-enumerable writable configurable string,
  `Name: message` plus `    at fnName` interpreter frames
  (no source locations — bytecode has no per-pc positions;
  JIT/builtin frames absent, tail-call frames collapsed).
  Covers constructed, subclassed (`super()`), AggregateError,
  DOMException and internally thrown errors, plus
  `Error.captureStackTrace` (with constructorOpt frame
  skipping), `Error.stackTraceLimit` (0/NaN header-only,
  Infinity all frames, non-number suppresses the property)
  and `Error.isError` (brand bit). Differential test
  `tests/36-error-stack.js`.
- Optional chaining completed: `a?.[k]` computed links parse
  (X bundle died on "property name expected"), `a?.b()` /
  `a?.[k]()` short-circuit on a nullish base without
  evaluating index/args, chains short-circuit through calls
  (`a?.b().c`, `a?.b?.().c`), `delete a?.b` is `true`, and a
  chain nested in call args / index / operands no longer
  leaks its short-circuit jump into the enclosing chain.
  Differential test `tests/37-optional-chain.js`.
- `Array.prototype.toString` recursed through ToPrimitive
  back into itself until the handler stack died —
  `String([1,2])`, `[1,2].toString()` and `"" + [1,2]` never
  returned. Now delegates to `join` per spec (overridden
  join honoured, non-callable join falls back to
  `[object Array]`). Differential test
  `tests/38-array-tostring.js`.

## 0.3.0 — 2026-12-21

- Family minor bump to 0.3.0 (complete Math surface and the
  API rounds since 0.2.0). `--version`, `navigator.userAgent`
  and the fetch User-Agent now report 0.3.0.
