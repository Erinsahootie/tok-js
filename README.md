# tok-js

A JavaScript engine written in [Tok](https://github.com/Erinsahootie/tok-lang),
built to be fast and embeddable — the long-term home is Pluto (Joel's
from-scratch Rust browser), where tok-js replaces QuickJS-NG and brings a JIT.

`js.tok` is the whole engine (~7,700 lines of Tok, one file). `cli.tok` is a
3-line CLI wrapper. `jit_shim.c` is a small host trampoline (see JIT below).

## Build & run

```sh
./build.sh                 # tokc cli.tok -> tok-js.s, clang + shim -> tok-js.elf
./tok-js.elf file.js
./tok-js.elf -e 'console.log(1+2)'
python3 tests/run.py       # differential tests vs Node
python3 bench/run.py       # benchmarks vs Node
```

Binary is ~434 KB. Startup is effectively instant (no JIT warmup, no snapshot).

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

`embed_example.tok` is a working host. API: `jsInit()` once (idempotent),
`jsEval(src) -> bool` per script. No main-only assumptions in the engine.

For Pluto (Rust host): the same seam is `jsInit`/`jsEval` plus the JIT
trampoline (`tok_jit_alloc`/`tok_jit_seal`/`tok_jit_call2`/`tok_libm_addr`),
which Rust provides natively. DOM bindings are the real coupling work; the
engine itself is host-agnostic.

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
  property loads and global loads, keyed by shape id at the call site.
- **String interning** for identifiers/keys; **rope strings** for large
  concatenations (O(1) concat, flatten on demand); shortest round-trip
  number formatting matching Node exactly (`0.1+0.2`, `1e+21`, `-0`, …).
- **Mark-sweep GC** over stack/frames/envs/consts/temp roots; free lists for
  values/cells/envs/objects/strings; size-class region allocator with
  splitting for property/element/env-cell storage. Everything lives in
  Tok's 64 MiB arena — no malloc, no GC pauses from a foreign runtime.
- **Closures** via cells: locals are cells, captured cells survive frame
  return, uncaptured cells recycle on return/unwind.

## JIT (stage 2, x86-64)

Hot functions and hot loops compile to native code, emitted byte-by-byte
from Tok (no bit ops in Tok — immediates are encoded with division/modulo):

- **Triggers:** function on first call if it contains a loop, else after
  100 calls; loop OSR after 200 back-edges (top-level loops included).
- **Eligible subset:** numeric locals/params, object params/locals read
  through shape-guarded property loads, array index/length guards,
  numeric globals, Math.* intrinsics, arithmetic/comparisons/branches/
  loops/superinstructions, self-recursion (native call), tail self-calls
  (jump). Kind inference (num/obj/bool/Math/self) over locals + operand
  stack; anything else (closures, `this`, `arguments`, heap stores,
  string ops) stays interpreted.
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
  (exact NaN/-0 semantics), round/pow/log/exp/trig via libm through the
  shim with JS edge-case wrappers (`Math.pow(1, NaN)` is NaN,
  `Math.round(-0.5)` is -0). `%` and `**` also compile.
- **Register allocation:** hottest numeric locals live in xmm2–xmm7 when
  the compiled region makes no calls (self-recursion/libm clobber xmm).
  Measured: jitloop 0.39 s → 0.21 s, top-level loop 0.093 s → 0.047 s;
  fib unchanged (it calls, so no registers — honest).
- **Host shim:** Tok has no function pointers, so mmap/mprotect/indirect
  call/libm addresses go through `jit_shim.c`. Code is mapped RW, then
  sealed RX after emission (W^X, verified with strace). Pluto's Rust
  host provides the same four functions.

Measured: top-level `sum` loop 10M 1.25 s interpreted → **0.047 s OSR**
(beats Node's 0.104 s wall incl. startup); objects bench 0.69 s →
**0.036 s**; `sum(50M)` function loop **0.21 s**; `fib(28)` **0.015 s**.

Next JIT steps (designed, not built): elements kinds + TypedArrays,
optimising tier (SSA IR, inlining, escape analysis), generational GC,
object stores in JIT code, trace-opt/deopt diagnostics.

## Language subset

Supported: `var`/`let`/`const`, destructuring (incl. defaults/rest/swap),
functions/closures/arrows/default+rest params/`arguments`, classes with
`extends` (default derived constructor calls super; explicit `super()` not
yet), template literals, spread (calls/arrays/objects), optional chaining
`a?.b`, `for`/`for-of`/`for-in`/`while`/`do-while`, `switch`, `try`/`catch`/
`finally`/`throw`, ternary, `===`/`==`, `instanceof`, `in`, `typeof`,
`delete`, compound assignment, `++`/`--` everywhere, labels not included.

Builtins: `console.log/error/warn`, `Math.*`, Array
push/pop/shift/unshift/slice/splice/join/indexOf/includes/map/filter/reduce/
forEach/find/findIndex/some/every/sort/reverse/concat/fill/flat/isArray/from,
String charAt/charCodeAt/indexOf/includes/startsWith/endsWith/slice/
substring/split/toUpperCase/toLowerCase/trim/repeat/replace/padStart/padEnd,
Object keys/values/entries/assign/create/freeze/getPrototypeOf/
setPrototypeOf, JSON parse/stringify, Function call/apply/bind,
Number/String/Boolean/Array/Object/Error, parseInt/parseFloat/isNaN/isFinite.

Not supported (deliberate): regex literals, generators, async/await, modules,
Proxy, Symbol, BigInt, getters/setters, private fields, explicit `super()`.
Strings are byte strings (UTF-8 bytes counted, not UTF-16 code units;
surrogate pairs not combined). `delete` undefines the property but keeps the
shape slot. Top-level `let`/`const` are frame locals (correct JS scoping,
but they don't persist across `jsEval` calls — `var` and function
declarations do). Sort is stable insertion sort. String bytes in the pool
are not compacted; the pool is 16 MiB.

## Numbers (this sandbox, median of 3, user time; Node includes ~0.08 s startup)

| bench | tok-js | Node | ratio |
|---|---|---|---|
| objects 2M prop loads (OSR) | 0.036 s | 0.103 s | **0.3×** |
| loop sum 10M (OSR) | 0.047 s | 0.104 s | **0.5×** |
| fib(28) recursive (JIT) | 0.015 s | 0.085 s | **0.2×** |
| strings concat/join | 0.128 s | 0.098 s | 1.3× |
| jitloop sum 50M (JIT) | 0.211 s | 0.161 s | 1.3× |
| gc 500k objects | 0.643 s | 0.119 s | 5.4× |
| closures 1M calls | 0.597 s | 0.088 s | 6.8× |
| arrays map/filter/reduce | 1.750 s | 0.161 s | 10.8× |

Honest read: JIT/OSR numeric and shape-stable object code beats Node's
wall clock on this box (startup included); the interpreter is still
5–11× behind V8 on GC, closures and array-callback work. Wins are size
(~434 KB binary, ~7,700 lines of Tok), instant startup, embeddability,
and a JIT path QuickJS doesn't have.

## Tests

`tests/` holds differential tests run under both Node and tok-js, comparing
stdout and exit code exactly: basics/coercion/number formatting, functions/
closures/arrows/array methods, objects/classes/JSON/destructuring,
errors/try-finally, JIT shape guards/poly/bailouts, loop OSR, Math
intrinsics and NaN/-0 edges. All 7 pass. Benchmarks verify identical
output vs Node.
