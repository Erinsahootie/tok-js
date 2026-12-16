// Host trampoline for tok-js JIT. Tok has no function pointers, so the
// embedder (this shim for CLI, Pluto's Rust host later) provides mmap +
// indirect call + libm addresses. Code is mapped RW, then sealed RX
// (W^X) after emission via tok_jit_seal.
#include <sys/mman.h>
#include <stddef.h>
#include <math.h>

void *tok_jit_alloc(long size) {
    long page = 4096;
    long n = (size + page - 1) / page * page;
    void *p = mmap(NULL, n, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    return p == MAP_FAILED ? NULL : p;
}
long tok_jit_seal(void *p, long size) {
    long page = 4096;
    long n = (size + page - 1) / page * page;
    return mprotect(p, n, PROT_READ | PROT_EXEC) == 0 ? 0 : -1;
}
double tok_jit_call_d(void *fn, double *args) {
    double (*f)(double *) = (double (*)(double *))fn;
    return f(args);
}
// JIT entry: f(args, bail) where args is f64 params/locals buffer and
// bail is i64[8] status block (0 ok/exit, 1 guard bailout).
double tok_jit_call2(void *fn, double *args, long *bail) {
    double (*f)(double *, long *) = (double (*)(double *, long *))fn;
    return f(args, bail);
}
// Exact JS Math.round (half toward +Infinity, -0 preserved).
static double tok_math_round(double x) {
    if (x != x || x == INFINITY || x == -INFINITY || x == 0.0) return x;
    double f = floor(x);
    double frac = x - f;
    double r = frac < 0.5 ? f : f + 1.0;
    if (r == 0.0 && x < 0.0) return -0.0;
    return r;
}
// Exact JS Math.pow edge cases libm gets wrong.
static double tok_math_pow(double x, double y) {
    if (y != y) return NAN;
    if ((x == 1.0 || x == -1.0) && (y == INFINITY || y == -INFINITY))
        return NAN;
    return pow(x, y);
}
// Addresses of libm / helper functions for JIT-emitted calls.
// IDs must match jitLibmAddr callers in js.tok.
long tok_libm_addr(long id) {
    switch (id) {
    case 1: return (long)(void *)tok_math_pow;
    case 2: return (long)(void *)log;
    case 3: return (long)(void *)exp;
    case 4: return (long)(void *)sin;
    case 5: return (long)(void *)cos;
    case 6: return (long)(void *)tan;
    case 7: return (long)(void *)asin;
    case 8: return (long)(void *)acos;
    case 9: return (long)(void *)atan;
    case 10: return (long)(void *)atan2;
    case 11: return (long)(void *)fmod;
    case 12: return (long)(void *)tok_math_round;
    default: return 0;
    }
}
