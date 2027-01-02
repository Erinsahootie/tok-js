# Engine research checklist (2026-12-15)

Distilled from the maintainer's research paste: tiered pipeline, hidden classes/ICs,
speculative optimisation, guards/deopt, JIT-friendly code patterns,
generational GC, leak hunting. Mapped against tok-js as built.

## Already have
- Lexer/Pratt parser -> AST, constant folding, bytecode compiler, stack VM
- Tier 0 interpreter + Tier 1 baseline JIT (hot numeric functions, x86-64)
- JIT stage 2 (2026-12-15): shape-guarded property loads in JIT code
  (mono -> poly 4 shapes, bailout-fed recompiles capped at 5, blacklist
  repeat failers), loop OSR with deopt resume at guard site (locals +
  operand-stack writeback), Math.* intrinsics (inline sqrt/abs/floor/
  ceil/trunc/sign/min/max, libm round/pow/log/exp/trig with JS edges),
  xmm2-7 register allocation for call-free regions, W^X code sealing.
  Bench: loop 1.25s -> 0.047s, objects 0.69s -> 0.036s, jitloop
  0.39s -> 0.21s (all vs Node wall incl. startup). Differential tests
  7/7 vs Node (tests/05-jit-shapes, 06-osr, 07-math).
- Hidden classes (shapes) + transition cache; inline caches on property
  and global loads keyed by shape id
- Entry guards on JIT (arity + all-number args); non-numeric falls back
  to interpreter. No in-code deopt needed yet: JIT subset cannot
  allocate, throw, or observe a non-number
- String interning, rope strings, superinstructions
- Mark-sweep GC, free lists, size-class region allocator, 64 MiB arena
- Differential tests vs Node (stdout + exit code exact)

## Missing / next, in order
1. DONE (above). Remaining from stage 2: object/array stores in JIT
   code, OSR entry at loop header (currently back-edge), regalloc
   across calls via spill/reload.
2. Elements kinds for arrays (packed int -> packed double -> packed
   object -> holey), bounds-check elimination in JIT loops,
   TypedArrays (Float64Array etc.) for numeric work.
3. Optimising tier (Tier 2): SSA IR, inlining small hot callees,
   escape analysis / scalar replacement, dead-code elimination,
   Smi-style integer specialisation. Cap re-optimisation attempts;
   mark repeat deopters unoptimisable.
4. Generational GC: nursery + scavenging (Cheney), promotion,
   remembered set / card table, write barriers, incremental/concurrent
   major marking. Current mark-sweep is stop-the-world over the arena.
5. Protector cells (Array.prototype etc.) before inlining builtins;
   prototype-mutation invalidation.
6. Value representation: tag/f64/id triples today (Tok has no bit ops /
   bitcast, so NaN-boxing is out until Tok grows them).
7. Diagnostics: --trace-opt / --trace-deopt equivalents, heap snapshot
   + retainer tree for leak hunting (sawtooth vs staircase).

## JIT-friendly patterns (for bench/test code and Pluto page JS)
- Same property order, initialise all fields up front, no delete
  (assign null), keep shapes monomorphic
- Stable argument types per function; keep ints in Smi range in hot loops
- Packed homogeneous arrays, no holes, stay in bounds, TypedArrays
  for heavy numeric work
- try/catch and eval/with outside hot loops; don't mutate prototypes;
  keep hot functions small enough to inline
