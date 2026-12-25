# Changelog — tok-js

Semantic versioning by stage/round: patch = small bugfixes,
minor = bigger features, major = breaking. tok-js follows the
Tok family version, recorded in `VERSION`.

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
