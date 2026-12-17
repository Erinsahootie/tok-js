// Host trampoline for tok-js JIT. Tok has no function pointers, so the
// embedder (this shim for CLI, Pluto's Rust host later) provides mmap +
// indirect call + libm addresses. Code is mapped RW, then sealed RX
// (W^X) after emission via tok_jit_seal.
#include <sys/mman.h>
#include <stddef.h>
#include <math.h>

// JIT code registry: realm reset (jsReset) frees every emitted
// code mapping, or each navigation leaks mmap'd pages. Fixed
// table; overflow just leaves the extra mappings for process
// exit (never a crash). Pluto's Rust host mirrors this.
#define TOK_JIT_MAX 32768
static void *tok_jit_ptrs[TOK_JIT_MAX];
static long tok_jit_lens[TOK_JIT_MAX];
static long tok_jit_count = 0;
void *tok_jit_alloc(long size) {
    long page = 4096;
    long n = (size + page - 1) / page * page;
    void *p = mmap(NULL, n, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return NULL;
    if (tok_jit_count < TOK_JIT_MAX) {
        tok_jit_ptrs[tok_jit_count] = p;
        tok_jit_lens[tok_jit_count] = n;
        tok_jit_count++;
    }
    return p;
}
long tok_jit_free_all(void) {
    long freed = tok_jit_count;
    for (long i = 0; i < tok_jit_count; i++)
        munmap(tok_jit_ptrs[i], (size_t)tok_jit_lens[i]);
    tok_jit_count = 0;
    return freed;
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

// Console host callback (embedding stage 2): tok-js formats the
// line and hands it here without a trailing newline. Levels:
// 0 log 1 info 2 debug 3 warn 4 error. CLI stub prints log/info/
// debug to stdout and warn/error to stderr, like Node. Pluto's
// Rust host captures (level, message) pairs instead.
#include <stdio.h>
void pluto_console(long level, const char *msg, long len) {
    FILE *out = (level == 3 || level == 4) ? stderr : stdout;
    if (len > 0) fwrite(msg, 1, (size_t)len, out);
    fputc('\n', out);
    fflush(out);
}

// DOM family 1 host defaults (C11): the CLI has no document, so
// these are inert -- empty title/name, about:blank, en-US, online,
// complete; setters/navigate/reload report "ignored" (0), matching
// Pluto's QuickJS bindings for a host with no document. Pluto's
// Rust host (tok_host.rs) provides the real stateful versions; the
// window/document/location/navigator prelude only runs there.
#include <string.h>
static long host_copy(const char *s, char *buf, long cap) {
    long n = (long)strlen(s);
    long w = n < cap ? n : cap;
    if (w > 0) memcpy(buf, s, (size_t)w);
    return n;
}
long pluto_host_title(char *buf, long cap) { return host_copy("", buf, cap); }
long pluto_host_set_title(const char *v, long n) { (void)v; (void)n; return 0; }
long pluto_host_url(char *buf, long cap) { return host_copy("about:blank", buf, cap); }
long pluto_host_navigate(const char *v, long n, long r) { (void)v; (void)n; (void)r; return 0; }
long pluto_host_reload(void) { return 0; }
long pluto_host_user_agent(char *buf, long cap) { return host_copy("", buf, cap); }
long pluto_host_language(char *buf, long cap) { return host_copy("en-US", buf, cap); }
long pluto_host_online(void) { return 1; }
long pluto_host_ready_state(char *buf, long cap) { return host_copy("complete", buf, cap); }
long pluto_host_window_name(char *buf, long cap) { return host_copy("", buf, cap); }
long pluto_host_set_window_name(const char *v, long n) { (void)v; (void)n; return 0; }

// Generic host ABI (Pluto DOM bindings stage A): the CLI has no
// host document, so every op reports absent (-1: null string /
// no handle), never a crash. Pluto's Rust host (tok_host.rs)
// dispatches the op table to its DomHost.
long pluto_host_call(long op, long a, const char *b, long bn,
                     const char *c, long cn, char *out, long cap) {
    (void)op; (void)a; (void)b; (void)bn; (void)c; (void)cn;
    (void)out; (void)cap;
    return -1;
}

// Startup snapshot blob (flip blocker 1): host-owned buffer the
// engine streams realm state into (pluto_snap_write) and back
// out of (pluto_snap_read, sequential cursor). Pluto's Rust host
// mirrors this with magic/version/build-hash/checksum
// validation; the CLI shim is a plain growable buffer.
#include <stdlib.h>
static unsigned char *snap_buf = NULL;
static long snap_len = 0;
static long snap_cap = 0;
static long snap_cursor = 0;
long pluto_snap_clear(void) { snap_len = 0; snap_cursor = 0; return 0; }
long pluto_snap_rewind(void) { snap_cursor = 0; return 0; }
long pluto_snap_write(const void *ptr, long len) {
    if (len < 0) return -1;
    if (snap_len + len > snap_cap) {
        long cap = snap_cap ? snap_cap : 1048576;
        while (cap < snap_len + len) cap *= 2;
        unsigned char *next = realloc(snap_buf, (size_t)cap);
        if (!next) return -1;
        snap_buf = next;
        snap_cap = cap;
    }
    memcpy(snap_buf + snap_len, ptr, (size_t)len);
    snap_len += len;
    return len;
}
long pluto_snap_read(void *ptr, long len) {
    if (len < 0 || snap_cursor + len > snap_len) return -1;
    memcpy(ptr, snap_buf + snap_cursor, (size_t)len);
    snap_cursor += len;
    return len;
}
