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
// The JIT emits x86-64 machine code; on any other host the
// CLI must run interpreter-only (jsSetJitEnabled(0)).
long tok_jit_supported(void) {
#if defined(__x86_64__)
    return 1;
#else
    return 0;
#endif
}
#define TOK_JIT_MAX 32768
static void *tok_jit_ptrs[TOK_JIT_MAX];
static long tok_jit_lens[TOK_JIT_MAX];
static long tok_jit_count = 0;
// Host API: allocate writable memory for JIT code emission (sealed later).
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
// Host API: free every JIT code mapping (realm reset).
long tok_jit_free_all(void) {
    long freed = tok_jit_count;
    for (long i = 0; i < tok_jit_count; i++)
        munmap(tok_jit_ptrs[i], (size_t)tok_jit_lens[i]);
    tok_jit_count = 0;
    return freed;
}
// Host API: seal JIT code memory read+execute (W^X) after emission.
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
// Exact cubes: libm cbrt(27) is 3.0000000000000004, JS wants 3.
static double tok_math_cbrt(double x) {
    double r = cbrt(x);
    double n = tok_math_round(r);
    if (n * n * n == x) return n;
    return r;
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
    case 13: return (long)(void *)hypot;
    case 14: return (long)(void *)log2;
    case 15: return (long)(void *)log10;
    case 16: return (long)(void *)log1p;
    case 17: return (long)(void *)expm1;
    case 18: return (long)(void *)tok_math_cbrt;
    case 19: return (long)(void *)sinh;
    case 20: return (long)(void *)cosh;
    case 21: return (long)(void *)tanh;
    case 22: return (long)(void *)asinh;
    case 23: return (long)(void *)acosh;
    case 24: return (long)(void *)atanh;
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

// Generic host ABI (Pluto DOM bindings stage A): Pluto ops
// (1000..8999) report absent in the CLI (-1: null string / no
// handle), never a crash; Pluto's Rust host (tok_host.rs)
// dispatches those to its DomHost. RT1 (2026-12-18) adds the
// CLI runtime host layer at ops 9000..9099, used only by
// runtime/prelude.js, which captures __tokHost and deletes the
// global before user code runs. The CLI is a local runtime:
// fetch/network here are host powers, no sandbox claim.
//   9000 now_us            -> i64 monotonic microseconds
//   9001 sleep_ms a=ms     -> 0
//   9002 random a=nbytes   -> wantStr base64
//   9003 fetch_start a=redirect(0 follow,1 manual,2 error)
//        b=base64(meta JSON) c=base64(body) -> id or -1
//   9004 fetch_poll a=id   -> wantStr JSON result, null pending
//   9005 fetch_abort a=id  -> 1
//   9006 compress   a=fmt(0 gzip,1 deflate,2 deflate-raw)
//        b=base64 -> wantStr base64 or null
//   9007 decompress a=fmt b=base64 -> wantStr base64 or null
//   9008 info              -> wantStr JSON {cpus,platform,arch}
//   9010..9099 RT4 Node compat ops (see tok_node_host_call)
//   9060..9089 RT5 Deno/Bun ops (spawn/serve/password, below)
// All strings crossing are ASCII (base64 / escaped JSON) so the
// engine's string byte pool never sees raw binary or UTF-8.
#include <pthread.h>
#include <stdlib.h>
#include <strings.h>
#include <time.h>
#include <unistd.h>
#include <sys/random.h>
#include <zlib.h>
#include "runtime_prelude.h"

// Prelude copy-out for cli.tok (family-1 pattern: returns full
// length, copies min(cap, len)).
long tok_cli_prelude(char *buf, long cap) {
    long w = tok_runtime_prelude_len < cap ? tok_runtime_prelude_len : cap;
    if (w > 0) memcpy(buf, tok_runtime_prelude, (size_t)w);
    return tok_runtime_prelude_len;
}

static long host_copy_n(const char *s, long n, char *buf, long cap) {
    long w = n < cap ? n : cap;
    if (w > 0) memcpy(buf, s, (size_t)w);
    return n;
}

// ---- base64 ----
static const char b64tab[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
static char *b64_encode(const unsigned char *in, long n, long *outn) {
    long cap = ((n + 2) / 3) * 4 + 1;
    char *out = malloc((size_t)cap);
    if (!out) return NULL;
    long o = 0;
    for (long i = 0; i < n; i += 3) {
        long rem = n - i;
        unsigned v = (unsigned)in[i] << 16;
        if (rem > 1) v |= (unsigned)in[i + 1] << 8;
        if (rem > 2) v |= in[i + 2];
        out[o++] = b64tab[(v >> 18) & 63];
        out[o++] = b64tab[(v >> 12) & 63];
        out[o++] = rem > 1 ? b64tab[(v >> 6) & 63] : '=';
        out[o++] = rem > 2 ? b64tab[v & 63] : '=';
    }
    out[o] = 0;
    *outn = o;
    return out;
}
static int b64_val(int ch) {
    if (ch >= 'A' && ch <= 'Z') return ch - 'A';
    if (ch >= 'a' && ch <= 'z') return ch - 'a' + 26;
    if (ch >= '0' && ch <= '9') return ch - '0' + 52;
    if (ch == '+') return 62;
    if (ch == '/') return 63;
    return -1;
}
static unsigned char *b64_decode(const char *in, long n, long *outn) {
    unsigned char *out = malloc((size_t)(n / 4 * 3 + 3));
    if (!out) return NULL;
    long o = 0;
    int acc = 0, accn = 0;
    for (long i = 0; i < n; i++) {
        if (in[i] == '=') break;
        int v = b64_val((unsigned char)in[i]);
        if (v < 0) continue;
        acc = (acc << 6) | v;
        accn += 6;
        if (accn >= 8) {
            accn -= 8;
            out[o++] = (unsigned char)(acc >> accn);
        }
    }
    *outn = o;
    return out;
}

// ---- growable byte buffer ----
typedef struct { char *p; long n, cap; } hbuf;
static int hbuf_put(hbuf *b, const void *src, long n) {
    if (b->n + n + 1 > b->cap) {
        long cap = b->cap ? b->cap : 4096;
        while (cap < b->n + n + 1) cap *= 2;
        char *next = realloc(b->p, (size_t)cap);
        if (!next) return 0;
        b->p = next; b->cap = cap;
    }
    memcpy(b->p + b->n, src, (size_t)n);
    b->n += n;
    b->p[b->n] = 0;
    return 1;
}
static int hbuf_lit(hbuf *b, const char *s) {
    return hbuf_put(b, s, (long)strlen(s));
}
// JSON string literal for arbitrary bytes (latin1 for >= 0x80).
static int hbuf_json_str(hbuf *b, const char *s, long n) {
    if (!hbuf_lit(b, "\"")) return 0;
    for (long i = 0; i < n; i++) {
        unsigned char ch = (unsigned char)s[i];
        char esc[8];
        if (ch == '"' || ch == '\\') {
            esc[0] = '\\'; esc[1] = (char)ch; esc[2] = 0;
            if (!hbuf_lit(b, esc)) return 0;
        } else if (ch < 0x20 || ch >= 0x7f) {
            snprintf(esc, sizeof esc, "\\u%04x", ch);
            if (!hbuf_lit(b, esc)) return 0;
        } else if (!hbuf_put(b, &ch, 1)) return 0;
    }
    return hbuf_lit(b, "\"");
}

// ---- fetch via libcurl (declared, no curl headers needed) ----
// Stable libcurl ABI: option/info numbers are part of the ABI.
typedef void CURL;
typedef int CURLcode;
struct curl_slist { char *data; struct curl_slist *next; };
extern CURL *curl_easy_init(void);
extern void curl_easy_cleanup(CURL *);
extern CURLcode curl_easy_perform(CURL *);
extern CURLcode curl_easy_setopt(CURL *, int, ...);
extern CURLcode curl_easy_getinfo(CURL *, int, ...);
extern const char *curl_easy_strerror(CURLcode);
extern struct curl_slist *curl_slist_append(struct curl_slist *,
                                            const char *);
extern void curl_slist_free_all(struct curl_slist *);
extern CURLcode curl_global_init(long);
#define CURLOPT_URL 10002
#define CURLOPT_WRITEDATA 10001
#define CURLOPT_WRITEFUNCTION 20011
#define CURLOPT_HEADERDATA 10029
#define CURLOPT_HEADERFUNCTION 20079
#define CURLOPT_HTTPHEADER 10023
#define CURLOPT_CUSTOMREQUEST 10036
#define CURLOPT_POSTFIELDS 10015
#define CURLOPT_POSTFIELDSIZE_LARGE 30120
#define CURLOPT_FOLLOWLOCATION 52
#define CURLOPT_MAXREDIRS 68
#define CURLOPT_NOSIGNAL 172
#define CURLOPT_ACCEPT_ENCODING 10102
#define CURLOPT_USERAGENT 10018
#define CURLOPT_NOPROGRESS 43
#define CURLOPT_XFERINFOFUNCTION 20219
#define CURLOPT_XFERINFODATA 10057
#define CURLOPT_CONNECTTIMEOUT_MS 156
#define CURLOPT_NOBODY 44
#define CURLINFO_RESPONSE_CODE 2097154
#define CURLINFO_EFFECTIVE_URL 1048577
#define TOK_FETCH_MAX_BODY (64L * 1024 * 1024)
#define TOK_FETCH_SLOTS 64

typedef struct {
    int used, done, aborted, redirect_mode;
    char *url, *method;
    char **hdr_names, **hdr_vals;
    long hdr_n;
    unsigned char *body;
    long body_n;
    char *result;      // JSON, built by the worker thread
    long result_n;
    pthread_t thread;
} fetch_slot;
static fetch_slot fetch_slots[TOK_FETCH_SLOTS];
static pthread_mutex_t fetch_mu = PTHREAD_MUTEX_INITIALIZER;
static int fetch_global_ready = 0;

// Minimal JSON reader for our own meta object:
// {"url":"..","method":"..","headers":[["k","v"],..]}
typedef struct { const char *p, *end; } jread;
static void jr_ws(jread *j) {
    while (j->p < j->end && (*j->p == ' ' || *j->p == '\n' ||
           *j->p == '\t' || *j->p == '\r')) j->p++;
}
static char *jr_string(jread *j) {
    jr_ws(j);
    if (j->p >= j->end || *j->p != '"') return NULL;
    j->p++;
    hbuf b = {0};
    while (j->p < j->end && *j->p != '"') {
        unsigned char ch = (unsigned char)*j->p++;
        if (ch == '\\' && j->p < j->end) {
            char e = *j->p++;
            unsigned cp = 0;
            int is_u = 0;
            switch (e) {
            case 'n': ch = '\n'; break;
            case 't': ch = '\t'; break;
            case 'r': ch = '\r'; break;
            case 'b': ch = '\b'; break;
            case 'f': ch = '\f'; break;
            case 'u': {
                is_u = 1;
                for (int i = 0; i < 4 && j->p < j->end; i++) {
                    char h = *j->p++;
                    cp <<= 4;
                    if (h >= '0' && h <= '9') cp |= (unsigned)(h - '0');
                    else if (h >= 'a' && h <= 'f') cp |= (unsigned)(h - 'a' + 10);
                    else if (h >= 'A' && h <= 'F') cp |= (unsigned)(h - 'A' + 10);
                }
                // surrogate pair
                if (cp >= 0xd800 && cp <= 0xdbff && j->end - j->p >= 6 &&
                    j->p[0] == '\\' && j->p[1] == 'u') {
                    unsigned lo = 0;
                    const char *q = j->p + 2;
                    for (int i = 0; i < 4; i++) {
                        char h = *q++;
                        lo <<= 4;
                        if (h >= '0' && h <= '9') lo |= (unsigned)(h - '0');
                        else if (h >= 'a' && h <= 'f') lo |= (unsigned)(h - 'a' + 10);
                        else if (h >= 'A' && h <= 'F') lo |= (unsigned)(h - 'A' + 10);
                    }
                    if (lo >= 0xdc00 && lo <= 0xdfff) {
                        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
                        j->p = q;
                    }
                }
                break;
            }
            default: ch = (unsigned char)e; break;
            }
            if (is_u) {
                char utf[4];
                long un = 0;
                if (cp < 0x80) utf[un++] = (char)cp;
                else if (cp < 0x800) {
                    utf[un++] = (char)(0xc0 | (cp >> 6));
                    utf[un++] = (char)(0x80 | (cp & 63));
                } else if (cp < 0x10000) {
                    utf[un++] = (char)(0xe0 | (cp >> 12));
                    utf[un++] = (char)(0x80 | ((cp >> 6) & 63));
                    utf[un++] = (char)(0x80 | (cp & 63));
                } else {
                    utf[un++] = (char)(0xf0 | (cp >> 18));
                    utf[un++] = (char)(0x80 | ((cp >> 12) & 63));
                    utf[un++] = (char)(0x80 | ((cp >> 6) & 63));
                    utf[un++] = (char)(0x80 | (cp & 63));
                }
                if (!hbuf_put(&b, utf, un)) { free(b.p); return NULL; }
                continue;
            }
        }
        if (!hbuf_put(&b, &ch, 1)) { free(b.p); return NULL; }
    }
    if (j->p < j->end) j->p++;  // closing quote
    if (!b.p) { b.p = malloc(1); if (b.p) b.p[0] = 0; }
    return b.p;
}
static int jr_expect(jread *j, char ch) {
    jr_ws(j);
    if (j->p < j->end && *j->p == ch) { j->p++; return 1; }
    return 0;
}

typedef struct {
    hbuf body;
    hbuf headers;   // JSON array text built incrementally
    long hdr_count;
    char status_text[256];
    int in_final;    // past the last status line (redirects reset)
    fetch_slot *slot;
} fetch_io;
static size_t fetch_write(char *ptr, size_t size, size_t nmemb, void *ud) {
    fetch_io *io = ud;
    long n = (long)(size * nmemb);
    if (io->body.n + n > TOK_FETCH_MAX_BODY) return 0;
    if (!hbuf_put(&io->body, ptr, n)) return 0;
    return (size_t)n;
}
static size_t fetch_header(char *ptr, size_t size, size_t nmemb, void *ud) {
    fetch_io *io = ud;
    long n = (long)(size * nmemb);
    // status line: reset (redirect chain / 100-continue)
    if (n >= 5 && memcmp(ptr, "HTTP/", 5) == 0) {
        io->headers.n = 0;
        if (io->headers.p) io->headers.p[0] = 0;
        io->hdr_count = 0;
        io->status_text[0] = 0;
        // "HTTP/1.1 200 OK" -> status text after code
        long i = 0;
        while (i < n && ptr[i] != ' ') i++;
        while (i < n && ptr[i] == ' ') i++;
        while (i < n && ptr[i] >= '0' && ptr[i] <= '9') i++;
        while (i < n && ptr[i] == ' ') i++;
        long w = 0;
        while (i < n && ptr[i] != '\r' && ptr[i] != '\n' &&
               w < (long)sizeof io->status_text - 1)
            io->status_text[w++] = ptr[i++];
        io->status_text[w] = 0;
        io->in_final = 1;
        return (size_t)n;
    }
    long colon = -1;
    for (long i = 0; i < n; i++) if (ptr[i] == ':') { colon = i; break; }
    if (colon <= 0) return (size_t)n;
    long vs = colon + 1, ve = n;
    while (vs < ve && (ptr[vs] == ' ' || ptr[vs] == '\t')) vs++;
    while (ve > vs && (ptr[ve - 1] == '\r' || ptr[ve - 1] == '\n' ||
           ptr[ve - 1] == ' ' || ptr[ve - 1] == '\t')) ve--;
    if (io->hdr_count > 0) hbuf_lit(&io->headers, ",");
    hbuf_lit(&io->headers, "[");
    hbuf_json_str(&io->headers, ptr, colon);
    hbuf_lit(&io->headers, ",");
    hbuf_json_str(&io->headers, ptr + vs, ve - vs);
    hbuf_lit(&io->headers, "]");
    io->hdr_count++;
    return (size_t)n;
}
static int fetch_progress(void *ud, long long dlt, long long dln,
                          long long ult, long long uln) {
    (void)dlt; (void)dln; (void)ult; (void)uln;
    fetch_slot *slot = ud;
    return slot->aborted ? 1 : 0;
}
static void *fetch_worker(void *ud) {
    fetch_slot *slot = ud;
    fetch_io io = {0};
    io.slot = slot;
    long status = 0;
    const char *error = NULL;
    char errbuf[256] = "";
    CURL *curl = curl_easy_init();
    if (!curl) {
        error = "curl_easy_init failed";
    } else {
        struct curl_slist *hdrs = NULL;
        int has_ua = 0, has_expect = 0;
        for (long i = 0; i < slot->hdr_n; i++) {
            hbuf line = {0};
            hbuf_lit(&line, slot->hdr_names[i]);
            hbuf_lit(&line, ": ");
            hbuf_lit(&line, slot->hdr_vals[i]);
            if (line.p) hdrs = curl_slist_append(hdrs, line.p);
            free(line.p);
            if (strcasecmp(slot->hdr_names[i], "user-agent") == 0) has_ua = 1;
            if (strcasecmp(slot->hdr_names[i], "expect") == 0) has_expect = 1;
        }
        if (!has_expect) hdrs = curl_slist_append(hdrs, "Expect:");
        curl_easy_setopt(curl, CURLOPT_URL, slot->url);
        curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, fetch_write);
        curl_easy_setopt(curl, CURLOPT_WRITEDATA, &io);
        curl_easy_setopt(curl, CURLOPT_HEADERFUNCTION, fetch_header);
        curl_easy_setopt(curl, CURLOPT_HEADERDATA, &io);
        curl_easy_setopt(curl, CURLOPT_HTTPHEADER, hdrs);
        curl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, slot->method);
        curl_easy_setopt(curl, CURLOPT_NOSIGNAL, 1L);
        curl_easy_setopt(curl, CURLOPT_ACCEPT_ENCODING, "");
        curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT_MS, 30000L);
        curl_easy_setopt(curl, CURLOPT_NOPROGRESS, 0L);
        curl_easy_setopt(curl, CURLOPT_XFERINFOFUNCTION, fetch_progress);
        curl_easy_setopt(curl, CURLOPT_XFERINFODATA, slot);
        if (!has_ua)
            curl_easy_setopt(curl, CURLOPT_USERAGENT, "tok-js/0.8.0");
        if (slot->redirect_mode == 0) {
            curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
            curl_easy_setopt(curl, CURLOPT_MAXREDIRS, 20L);
        }
        if (strcmp(slot->method, "HEAD") == 0)
            curl_easy_setopt(curl, CURLOPT_NOBODY, 1L);
        if (slot->body_n > 0 || (strcmp(slot->method, "POST") == 0) ||
            (strcmp(slot->method, "PUT") == 0) ||
            (strcmp(slot->method, "PATCH") == 0)) {
            curl_easy_setopt(curl, CURLOPT_POSTFIELDS,
                             slot->body ? (char *)slot->body : "");
            curl_easy_setopt(curl, CURLOPT_POSTFIELDSIZE_LARGE,
                             (long long)slot->body_n);
        }
        CURLcode rc = curl_easy_perform(curl);
        if (rc != 0) {
            snprintf(errbuf, sizeof errbuf, "%s", curl_easy_strerror(rc));
            error = errbuf;
        } else {
            curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
            char *eff = NULL;
            curl_easy_getinfo(curl, CURLINFO_EFFECTIVE_URL, &eff);
            hbuf r = {0};
            char num[64];
            hbuf_lit(&r, "{\"status\":");
            snprintf(num, sizeof num, "%ld", status);
            hbuf_lit(&r, num);
            hbuf_lit(&r, ",\"statusText\":");
            hbuf_json_str(&r, io.status_text, (long)strlen(io.status_text));
            hbuf_lit(&r, ",\"url\":");
            hbuf_json_str(&r, eff ? eff : slot->url,
                          (long)strlen(eff ? eff : slot->url));
            hbuf_lit(&r, ",\"headers\":[");
            if (io.headers.p) hbuf_put(&r, io.headers.p, io.headers.n);
            hbuf_lit(&r, "],\"body\":\"");
            long bn = 0;
            char *b64 = b64_encode((unsigned char *)(io.body.p ? io.body.p : ""),
                                   io.body.n, &bn);
            if (b64) { hbuf_put(&r, b64, bn); free(b64); }
            hbuf_lit(&r, "\"}");
            pthread_mutex_lock(&fetch_mu);
            slot->result = r.p;
            slot->result_n = r.n;
            slot->done = 1;
            pthread_mutex_unlock(&fetch_mu);
        }
        curl_slist_free_all(hdrs);
        curl_easy_cleanup(curl);
    }
    if (error) {
        hbuf r = {0};
        hbuf_lit(&r, "{\"error\":");
        hbuf_json_str(&r, slot->aborted ? "aborted" : error,
                      (long)strlen(slot->aborted ? "aborted" : error));
        hbuf_lit(&r, "}");
        pthread_mutex_lock(&fetch_mu);
        slot->result = r.p;
        slot->result_n = r.n;
        slot->done = 1;
        pthread_mutex_unlock(&fetch_mu);
    }
    free(io.body.p);
    free(io.headers.p);
    return NULL;
}
static void fetch_slot_free(fetch_slot *slot) {
    free(slot->url); free(slot->method);
    for (long i = 0; i < slot->hdr_n; i++) {
        free(slot->hdr_names[i]); free(slot->hdr_vals[i]);
    }
    free(slot->hdr_names); free(slot->hdr_vals);
    free(slot->body); free(slot->result);
    memset(slot, 0, sizeof *slot);
}
static long fetch_start(long redirect_mode, const char *b, long bn,
                        const char *c, long cn) {
    long meta_n = 0, body_n = 0;
    unsigned char *meta = b64_decode(b, bn, &meta_n);
    unsigned char *body = b64_decode(c, cn, &body_n);
    if (!meta || body_n > TOK_FETCH_MAX_BODY) {
        free(meta); free(body);
        return -1;
    }
    jread j = { (const char *)meta, (const char *)meta + meta_n };
    char *url = NULL, *method = NULL;
    char **names = NULL, **vals = NULL;
    long hdr_n = 0, hdr_cap = 0;
    int ok = jr_expect(&j, '{');
    while (ok) {
        jr_ws(&j);
        if (jr_expect(&j, '}')) break;
        char *key = jr_string(&j);
        if (!key || !jr_expect(&j, ':')) { free(key); ok = 0; break; }
        if (strcmp(key, "url") == 0) url = jr_string(&j);
        else if (strcmp(key, "method") == 0) method = jr_string(&j);
        else if (strcmp(key, "headers") == 0) {
            if (!jr_expect(&j, '[')) ok = 0;
            while (ok) {
                jr_ws(&j);
                if (jr_expect(&j, ']')) break;
                if (!jr_expect(&j, '[')) { ok = 0; break; }
                char *hn = jr_string(&j);
                if (!jr_expect(&j, ',')) { free(hn); ok = 0; break; }
                char *hv = jr_string(&j);
                if (!jr_expect(&j, ']') || !hn || !hv) {
                    free(hn); free(hv); ok = 0; break;
                }
                if (hdr_n >= hdr_cap) {
                    hdr_cap = hdr_cap ? hdr_cap * 2 : 8;
                    names = realloc(names, (size_t)hdr_cap * sizeof(char *));
                    vals = realloc(vals, (size_t)hdr_cap * sizeof(char *));
                }
                names[hdr_n] = hn; vals[hdr_n] = hv; hdr_n++;
                jr_ws(&j);
                if (!jr_expect(&j, ',')) {
                    if (jr_expect(&j, ']')) break;
                    ok = 0;
                }
            }
        } else {
            // skip unknown value (string only in our meta)
            char *skip = jr_string(&j);
            free(skip);
        }
        free(key);
        jr_ws(&j);
        if (jr_expect(&j, ',')) continue;
        if (jr_expect(&j, '}')) break;
        ok = 0;
    }
    free(meta);
    if (!ok || !url || !method) {
        free(url); free(method); free(body);
        for (long i = 0; i < hdr_n; i++) { free(names[i]); free(vals[i]); }
        free(names); free(vals);
        return -1;
    }
    pthread_mutex_lock(&fetch_mu);
    if (!fetch_global_ready) {
        curl_global_init(3 /* CURL_GLOBAL_ALL */);
        fetch_global_ready = 1;
    }
    long id = -1;
    for (long i = 0; i < TOK_FETCH_SLOTS; i++) {
        if (!fetch_slots[i].used) { id = i; break; }
    }
    if (id >= 0) {
        fetch_slot *slot = &fetch_slots[id];
        memset(slot, 0, sizeof *slot);
        slot->used = 1;
        slot->redirect_mode = (int)redirect_mode;
        slot->url = url; slot->method = method;
        slot->hdr_names = names; slot->hdr_vals = vals;
        slot->hdr_n = hdr_n;
        slot->body = body; slot->body_n = body_n;
        if (pthread_create(&slot->thread, NULL, fetch_worker, slot) != 0) {
            fetch_slot_free(slot);
            id = -1;
        } else {
            pthread_detach(slot->thread);
        }
    }
    pthread_mutex_unlock(&fetch_mu);
    if (id < 0) {
        free(url); free(method); free(body);
        for (long i = 0; i < hdr_n; i++) { free(names[i]); free(vals[i]); }
        free(names); free(vals);
    }
    return id;
}

// ---- compression via zlib ----
static long host_compress(long fmt, int decompress, const char *b, long bn,
                          char *out, long cap) {
    long in_n = 0;
    unsigned char *in = b64_decode(b, bn, &in_n);
    if (!in) return -1;
    int wbits = fmt == 0 ? 31 : fmt == 2 ? -15 : 15;
    hbuf res = {0};
    z_stream zs;
    memset(&zs, 0, sizeof zs);
    int rc;
    if (decompress) rc = inflateInit2(&zs, wbits);
    else rc = deflateInit2(&zs, Z_DEFAULT_COMPRESSION, Z_DEFLATED,
                           wbits, 8, Z_DEFAULT_STRATEGY);
    if (rc != Z_OK) { free(in); return -1; }
    zs.next_in = in;
    zs.avail_in = (unsigned)in_n;
    unsigned char chunk[65536];
    do {
        zs.next_out = chunk;
        zs.avail_out = sizeof chunk;
        rc = decompress ? inflate(&zs, Z_NO_FLUSH)
                        : deflate(&zs, Z_FINISH);
        long produced = (long)(sizeof chunk - zs.avail_out);
        if (produced > 0 && !hbuf_put(&res, chunk, produced)) rc = Z_MEM_ERROR;
        if (res.n > 256L * 1024 * 1024) rc = Z_MEM_ERROR;
    } while (rc == Z_OK || (rc == Z_BUF_ERROR && !decompress));
    if (decompress) inflateEnd(&zs); else deflateEnd(&zs);
    free(in);
    if (rc != Z_STREAM_END) { free(res.p); return -1; }
    long bn2 = 0;
    char *b64 = b64_encode((unsigned char *)(res.p ? res.p : ""), res.n, &bn2);
    free(res.p);
    if (!b64) return -1;
    long r = host_copy_n(b64, bn2, out, cap);
    free(b64);
    return r;
}

// ---- RT4 Node compat host ops (9010..9099, CLI only) ----
// Used only by runtime/node_compat.js (spliced into the CLI
// prelude closure at build time; Pluto never links this file
// and its Rust host returns -1 for 9000s). The CLI is a local
// runtime: fs/process/network here are host powers by design,
// no sandbox claim. All path/data strings cross base64-encoded
// (ASCII only); results are JSON with base64 fields, or
// {"error":errno}. String-returning ops may be retried by the
// engine with a larger buffer, so they must be idempotent or
// return small results (stdin reads are chunk-capped).
//   9010 info2        -> JSON process/os snapshot (see below)
//   9011 exit a=code  -> exit(code), never returns
//   9012 write a=fd b=b64 -> bytes written or -errno
//   9013 stdin_read a=max -> JSON {data:b64}|{eof:1}|{again:1}
//   9014 now_ns       -> monotonic ns (as double via i64)
//   9015 usage        -> JSON {rss,heapTotal,heapUsed,user,system}
//   9016 chdir b=b64path -> 0 or -errno
//   9017 env a=1 set/0 unset b=b64name c=b64value -> 0/-errno
//   9018 kill a=pid b=signal-number-string -> 0 or -errno
//   9019 umask a=mask|-1 -> previous mask
//   9020 stat a=follow b=b64path -> JSON stat | {error}
//   9021 readfile b=b64path -> {data:b64} | {error}
//   9022 writefile a=flags|(mode<<4) b=b64path c=b64data
//        flags: 0 w, 1 a, 2 wx, 3 ax, 4 r+  -> {bytes}|{error}
//   9023 readdir b=b64path -> {entries:[[b64name,type],..]}
//   9024 mkdir a=mode b=b64path -> {} | {error}
//   9025 rmdir / 9026 unlink b=b64path
//   9027 rename b=b64old c=b64new
//   9028 copyfile a=excl b=b64src c=b64dst
//   9029 truncate a=len b=b64path
//   9030 chmod a=mode b=b64path
//   9031 access a=mode b=b64path -> 0 or -errno (numeric)
//   9032 realpath b=b64path -> {path:b64} | {error}
//   9033 symlink b=b64target c=b64path
//   9034 link b=b64existing c=b64new
//   9035 readlink b=b64path -> {path:b64} | {error}
//   9036 utimes b=b64path c="[atimeMs,mtimeMs]"
//   9037 mkdtemp b=b64prefix -> {path:b64} | {error}
//   9038 open a=mode b=b64path c=flags-string -> {fd} | {error}
//   9039 read a=fd c="[length,position]" -> {data:b64,bytesRead}
//   9040 write_fd a=fd b=b64data c=position-string -> {bytes}
//   9041 close a=fd -> {} | {error}
//   9042 fstat a=fd -> JSON stat | {error}
//   9043 fsync a=fd*2+dataonly -> {} | {error}
//   9044 ftruncate a=fd c=len-string
//   9045 fchmod a=fd c=mode-string
//   9050 dns_lookup a=family b=b64host -> {addresses:[[ip,fam]]}
//   9051 net_interfaces -> {ifaces:{name:[[addr,fam,netmask,
//        internal,mac],..]}}
//   9052 signal_watch a=signum -> 0 (handler records pending)
//   9053 signal_poll -> pending signum or 0 (clears it)
//   9054 set_exit_code a=code -> 0 (cli.tok reads it back)
//   9055 abort -> raise SIGABRT, never returns
//   9090 readfile_text b=b64path -> raw file bytes as a string
//        (module-source transport, RT6: the b64/JSON/Buffer
//        path OOMs on React-sized 500KB sources); null on error
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <dirent.h>
#include <pwd.h>
#include <netdb.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <arpa/inet.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/utsname.h>
#include <sys/sysinfo.h>
#include <sys/resource.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <termios.h>
extern char **environ;

// Entry info handed over by cli.tok before the prelude runs.
static char *cli_main_script = NULL;   // absolute path or NULL (-e)
static char **cli_main_args = NULL;
static long cli_main_argn = 0;
static long cli_exit_code = 0;
static char *dup_slice(const char *s, long n) {
    char *p = malloc((size_t)n + 1);
    if (!p) return NULL;
    memcpy(p, s, (size_t)n);
    p[n] = 0;
    return p;
}
long tok_cli_set_main(const char *s, long n) {
    free(cli_main_script);
    cli_main_script = n > 0 ? dup_slice(s, n) : NULL;
    return 0;
}
long tok_cli_add_arg(const char *s, long n) {
    cli_main_args = realloc(cli_main_args,
                            (size_t)(cli_main_argn + 1) * sizeof(char *));
    if (!cli_main_args) return -1;
    cli_main_args[cli_main_argn++] = dup_slice(s, n);
    return 0;
}
long tok_cli_get_exit_code(void) { return cli_exit_code; }
long tok_cli_exists(const char *s, long n) {
    char *path = dup_slice(s, n);
    if (!path) return 0;
    struct stat st;
    int ok = stat(path, &st) == 0 && S_ISREG(st.st_mode);
    free(path);
    return ok ? 1 : 0;
}
// Absolute path for cli.tok: realpath when it exists, else
// cwd-joined (lexical). Returns full length, copies min(cap).
long tok_cli_abspath(const char *s, long n, char *buf, long cap) {
    char *path = dup_slice(s, n);
    if (!path) return -1;
    char resolved[4096];
    const char *out = NULL;
    char joined[8192];
    if (realpath(path, resolved)) {
        out = resolved;
    } else if (path[0] == '/') {
        out = path;
    } else {
        char cwd[4096];
        if (!getcwd(cwd, sizeof cwd)) { free(path); return -1; }
        snprintf(joined, sizeof joined, "%s/%s", cwd, path);
        out = joined;
    }
    long r = host_copy_n(out, (long)strlen(out), buf, cap);
    free(path);
    return r;
}

static int hbuf_b64_json(hbuf *b, const void *src, long n) {
    long bn = 0;
    char *enc = b64_encode((const unsigned char *)src, n, &bn);
    if (!enc) return 0;
    int ok = hbuf_lit(b, "\"") && hbuf_put(b, enc, bn) &&
             hbuf_lit(b, "\"");
    free(enc);
    return ok;
}
static long json_out(hbuf *b, char *out, long cap) {
    long r = host_copy_n(b->p ? b->p : "{}", b->n, out, cap);
    free(b->p);
    return r;
}
static long json_error(int e, char *out, long cap) {
    hbuf b = {0};
    char num[64];
    snprintf(num, sizeof num, "{\"error\":%d}", e);
    hbuf_lit(&b, num);
    return json_out(&b, out, cap);
}
static long json_ok(char *out, long cap) {
    return host_copy_n("{}", 2, out, cap);
}
// Decode a base64 path argument to a NUL-terminated string.
static char *path_arg(const char *b, long bn) {
    long n = 0;
    unsigned char *raw = b64_decode(b, bn, &n);
    if (!raw) return NULL;
    char *p = realloc(raw, (size_t)n + 1);
    if (!p) { free(raw); return NULL; }
    p[n] = 0;
    return p;
}
static void stat_json(hbuf *b, const struct stat *st) {
    char num[512];
    int kind = S_ISREG(st->st_mode) ? 1 : S_ISDIR(st->st_mode) ? 2 :
               S_ISLNK(st->st_mode) ? 3 : S_ISFIFO(st->st_mode) ? 4 :
               S_ISSOCK(st->st_mode) ? 5 : S_ISBLK(st->st_mode) ? 6 :
               S_ISCHR(st->st_mode) ? 7 : 0;
    snprintf(num, sizeof num,
             "{\"dev\":%lld,\"ino\":%lld,\"mode\":%lld,\"nlink\":%lld,"
             "\"uid\":%lld,\"gid\":%lld,\"rdev\":%lld,\"size\":%lld,"
             "\"blksize\":%lld,\"blocks\":%lld,"
             "\"atimeMs\":%.3f,\"mtimeMs\":%.3f,\"ctimeMs\":%.3f,"
             "\"birthtimeMs\":%.3f,\"kind\":%d}",
             (long long)st->st_dev, (long long)st->st_ino,
             (long long)st->st_mode, (long long)st->st_nlink,
             (long long)st->st_uid, (long long)st->st_gid,
             (long long)st->st_rdev, (long long)st->st_size,
             (long long)st->st_blksize, (long long)st->st_blocks,
             st->st_atim.tv_sec * 1000.0 + st->st_atim.tv_nsec / 1e6,
             st->st_mtim.tv_sec * 1000.0 + st->st_mtim.tv_nsec / 1e6,
             st->st_ctim.tv_sec * 1000.0 + st->st_ctim.tv_nsec / 1e6,
             st->st_ctim.tv_sec * 1000.0 + st->st_ctim.tv_nsec / 1e6,
             kind);
    hbuf_lit(b, num);
}

static volatile sig_atomic_t sig_pending[64];
static void sig_record(int sig) {
    if (sig > 0 && sig < 64) sig_pending[sig] = 1;
}

static long node_info(char *out, long cap) {
    hbuf b = {0};
    char num[256];
    char cwd[4096] = "";
    getcwd(cwd, sizeof cwd);
    char exe[4096] = "";
    ssize_t en = readlink("/proc/self/exe", exe, sizeof exe - 1);
    if (en > 0) exe[en] = 0;
    struct utsname un;
    memset(&un, 0, sizeof un);
    uname(&un);
    char host_name[256] = "";
    gethostname(host_name, sizeof host_name - 1);
    const char *home = getenv("HOME");
    struct passwd *pw = getpwuid(getuid());
    if (!home && pw) home = pw->pw_dir;
    const char *tmp = getenv("TMPDIR");
    if (!tmp || !*tmp) tmp = "/tmp";
    struct sysinfo si;
    memset(&si, 0, sizeof si);
    sysinfo(&si);
    long totalmem = (long)si.totalram * si.mem_unit;
    long freemem = (long)si.freeram * si.mem_unit;
    // cpu model + speed from /proc/cpuinfo, times from /proc/stat
    char model[256] = "unknown";
    long speed = 0;
    FILE *f = fopen("/proc/cpuinfo", "r");
    if (f) {
        char line[512];
        int got_model = 0;
        while (fgets(line, sizeof line, f)) {
            if (!got_model && strncmp(line, "model name", 10) == 0) {
                char *colon = strchr(line, ':');
                if (colon) {
                    colon++;
                    while (*colon == ' ') colon++;
                    snprintf(model, sizeof model, "%s", colon);
                    model[strcspn(model, "\n")] = 0;
                    got_model = 1;
                }
            }
            if (strncmp(line, "cpu MHz", 7) == 0) {
                char *colon = strchr(line, ':');
                if (colon) speed = (long)atof(colon + 1);
                break;
            }
        }
        fclose(f);
    }
    long cpus = sysconf(_SC_NPROCESSORS_ONLN);
    if (cpus < 1) cpus = 1;
    long long cpu_times[256][5];
    long cpu_time_n = 0;
    f = fopen("/proc/stat", "r");
    if (f) {
        char line[1024];
        while (fgets(line, sizeof line, f) && cpu_time_n < 256) {
            if (strncmp(line, "cpu", 3) != 0 || line[3] < '0' ||
                line[3] > '9')
                continue;
            long long v[8] = {0};
            sscanf(line + 3, "%*d %lld %lld %lld %lld %lld %lld %lld",
                   &v[0], &v[1], &v[2], &v[3], &v[4], &v[5], &v[6]);
            // USER_HZ ticks -> ms (100 Hz on Linux x86_64/arm64)
            cpu_times[cpu_time_n][0] = v[0] * 10;
            cpu_times[cpu_time_n][1] = v[1] * 10;
            cpu_times[cpu_time_n][2] = v[2] * 10;
            cpu_times[cpu_time_n][3] = v[3] * 10;
            cpu_times[cpu_time_n][4] = v[5] * 10;
            cpu_time_n++;
        }
        fclose(f);
    }
    double load[3] = {0, 0, 0};
    getloadavg(load, 3);
    struct winsize ws;
    long cols = 0, rows = 0;
    if (ioctl(1, TIOCGWINSZ, &ws) == 0) {
        cols = ws.ws_col;
        rows = ws.ws_row;
    }
#if defined(__x86_64__)
    const char *arch = "x64";
#elif defined(__aarch64__)
    const char *arch = "arm64";
#elif defined(__riscv)
    const char *arch = "riscv64";
#else
    const char *arch = "unknown";
#endif
#if defined(__APPLE__)
    const char *platform = "darwin";
#else
    const char *platform = "linux";
#endif
    hbuf_lit(&b, "{");
    snprintf(num, sizeof num,
             "\"pid\":%ld,\"ppid\":%ld,\"uid\":%ld,\"gid\":%ld,",
             (long)getpid(), (long)getppid(), (long)getuid(),
             (long)getgid());
    hbuf_lit(&b, num);
    hbuf_lit(&b, "\"execPath\":");
    hbuf_b64_json(&b, exe, (long)strlen(exe));
    hbuf_lit(&b, ",\"script\":");
    if (cli_main_script)
        hbuf_b64_json(&b, cli_main_script,
                      (long)strlen(cli_main_script));
    else
        hbuf_lit(&b, "null");
    hbuf_lit(&b, ",\"args\":[");
    for (long i = 0; i < cli_main_argn; i++) {
        if (i) hbuf_lit(&b, ",");
        hbuf_b64_json(&b, cli_main_args[i],
                      (long)strlen(cli_main_args[i]));
    }
    hbuf_lit(&b, "],\"cwd\":");
    hbuf_b64_json(&b, cwd, (long)strlen(cwd));
    hbuf_lit(&b, ",\"homedir\":");
    hbuf_b64_json(&b, home ? home : "", home ? (long)strlen(home) : 0);
    hbuf_lit(&b, ",\"tmpdir\":");
    hbuf_b64_json(&b, tmp, (long)strlen(tmp));
    hbuf_lit(&b, ",\"hostname\":");
    hbuf_b64_json(&b, host_name, (long)strlen(host_name));
    hbuf_lit(&b, ",\"type\":");
    hbuf_b64_json(&b, un.sysname, (long)strlen(un.sysname));
    hbuf_lit(&b, ",\"release\":");
    hbuf_b64_json(&b, un.release, (long)strlen(un.release));
    hbuf_lit(&b, ",\"machine\":");
    hbuf_b64_json(&b, un.machine, (long)strlen(un.machine));
    hbuf_lit(&b, ",\"username\":");
    const char *user = pw ? pw->pw_name : "";
    hbuf_b64_json(&b, user, (long)strlen(user));
    hbuf_lit(&b, ",\"shell\":");
    const char *shell = pw ? pw->pw_shell : "";
    hbuf_b64_json(&b, shell, (long)strlen(shell));
    snprintf(num, sizeof num,
             ",\"platform\":\"%s\",\"arch\":\"%s\","
             "\"totalmem\":%ld,\"freemem\":%ld,\"uptime\":%ld,"
             "\"loadavg\":[%.4f,%.4f,%.4f],"
             "\"isTTY\":[%d,%d,%d],\"columns\":%ld,\"rows\":%ld,",
             platform, arch, totalmem, freemem, (long)si.uptime,
             load[0], load[1], load[2],
             isatty(0) ? 1 : 0, isatty(1) ? 1 : 0, isatty(2) ? 1 : 0,
             cols, rows);
    hbuf_lit(&b, num);
    hbuf_lit(&b, "\"cpus\":[");
    for (long i = 0; i < cpus; i++) {
        if (i) hbuf_lit(&b, ",");
        hbuf_lit(&b, "{\"model\":");
        hbuf_b64_json(&b, model, (long)strlen(model));
        long long *t = cpu_times[i < cpu_time_n ? i : 0];
        snprintf(num, sizeof num,
                 ",\"speed\":%ld,\"times\":{\"user\":%lld,\"nice\":%lld,"
                 "\"sys\":%lld,\"idle\":%lld,\"irq\":%lld}}",
                 speed, t[0], t[1], t[2], t[3], t[4]);
        hbuf_lit(&b, num);
    }
    hbuf_lit(&b, "],\"env\":[");
    int first = 1;
    for (char **e = environ; e && *e; e++) {
        char *eq = strchr(*e, '=');
        if (!eq) continue;
        if (!first) hbuf_lit(&b, ",");
        first = 0;
        hbuf_lit(&b, "[");
        hbuf_b64_json(&b, *e, eq - *e);
        hbuf_lit(&b, ",");
        hbuf_b64_json(&b, eq + 1, (long)strlen(eq + 1));
        hbuf_lit(&b, "]");
    }
    hbuf_lit(&b, "]}");
    return json_out(&b, out, cap);
}

// ---- RT5 Deno/Bun host ops (9060..9089, CLI only) ----
// Used only by runtime/deno_bun_compat.js. Same stance as RT4:
// the CLI is a local runtime, spawn/serve are host powers by
// design, no sandbox claim. Poll ops cache their JSON result
// until it has been copied out whole (the engine may retry a
// string op with a larger buffer, so a poll must be idempotent
// until consumed -- same pattern as fetch_poll 9004).
//   9060 spawn_start b=b64(meta JSON) -> id or -errno
//        meta {cmd:[b64..],cwd:b64|null,env:[[b64,b64]]|null,
//              stdin:0 inherit/1 pipe/2 ignore,stdout,stderr}
//   9061 spawn_poll a=id -> JSON {pid,exited,code,signal,
//        stdout:b64,stderr:b64} (incremental chunks)
//   9062 spawn_write a=id b=b64 -> bytes queued or -errno
//   9063 spawn_stdin_close a=id -> 0
//   9064 spawn_kill a=id b=signal-number-string -> 0 or -errno
//   9065 spawn_release a=id -> 0 (reaps; kills if still running)
//   9070 serve_start b=b64(meta {host:b64,port}) ->
//        JSON {id,port,hostname:b64} or {error}
//   9071 serve_poll a=id -> JSON {none:1} or one request
//        {req,method,path:b64,headers:[[b64,b64]],body:b64,
//         remote:b64,remotePort}
//   9072 serve_respond a=id b=b64(meta {req,status,
//        statusText:b64,headers:[[b64,b64]]}) c=b64(body)
//   9073 serve_close a=id -> 0
//   9080 password_hash b=b64(password) c=meta JSON plain
//        {algo:"argon2id"|"bcrypt",cost,memory,time}
//        -> wantStr encoded hash, or -1 when the host library
//        (libargon2 / libcrypt, dlopen'd) is unavailable
//   9081 password_verify b=b64(password) c=b64(hash)
//        -> 1 match, 0 mismatch, -1 unsupported/unavailable
//   9084 lseek a=fd b=offset-string c=whence-string
//        -> new position or -errno
#include <sys/wait.h>
#include <poll.h>
#include <netinet/in.h>
#include <dlfcn.h>
#include <limits.h>

// -- shared meta-JSON readers (our own shapes only) --
// jr_string/jr_expect/jr_ws are defined with the fetch code.
static int jr_key(jread *j, char **key) {
    jr_ws(j);
    if (j->p < j->end && *j->p == ',') j->p++;
    jr_ws(j);
    if (j->p < j->end && *j->p == '}') return 0;
    *key = jr_string(j);
    if (!*key) return -1;
    if (!jr_expect(j, ':')) { free(*key); return -1; }
    return 1;
}
static long jr_number(jread *j) {
    jr_ws(j);
    char tmp[32];
    long n = 0;
    while (j->p < j->end && n < 30 &&
           ((*j->p >= '0' && *j->p <= '9') || *j->p == '-' ||
            *j->p == '.'))
        tmp[n++] = *j->p++;
    tmp[n] = 0;
    return atol(tmp);
}
static int jr_is_null(jread *j) {
    jr_ws(j);
    if (j->end - j->p >= 4 && memcmp(j->p, "null", 4) == 0) {
        j->p += 4;
        return 1;
    }
    return 0;
}
// Decode a base64 JSON string value into a malloc'd C string.
static char *jr_b64_string(jread *j) {
    char *enc = jr_string(j);
    if (!enc) return NULL;
    long n = 0;
    unsigned char *raw = b64_decode(enc, (long)strlen(enc), &n);
    free(enc);
    if (!raw) return NULL;
    char *p = realloc(raw, (size_t)n + 1);
    if (!p) { free(raw); return NULL; }
    p[n] = 0;
    return p;
}
static void free_strv(char **v, long n) {
    if (!v) return;
    for (long i = 0; i < n; i++) free(v[i]);
    free(v);
}

// -- spawn --
#define TOK_SPAWN_SLOTS 64
typedef struct {
    int used;
    pid_t pid;
    int stdin_fd, stdout_fd, stderr_fd;
    hbuf stdin_buf;
    long stdin_off;
    int stdin_closed;
    int exited, code, signal_no;
    char *pending;
    long pending_n;
} spawn_slot;
static spawn_slot spawn_slots[TOK_SPAWN_SLOTS];

static void spawn_slot_clear(spawn_slot *s) {
    if (s->stdin_fd >= 0) close(s->stdin_fd);
    if (s->stdout_fd >= 0) close(s->stdout_fd);
    if (s->stderr_fd >= 0) close(s->stderr_fd);
    free(s->stdin_buf.p);
    free(s->pending);
    memset(s, 0, sizeof *s);
    s->stdin_fd = s->stdout_fd = s->stderr_fd = -1;
}
static int set_nonblock_cloexec(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags >= 0) fcntl(fd, F_SETFL, flags | O_NONBLOCK);
    int fdflags = fcntl(fd, F_GETFD, 0);
    if (fdflags >= 0) fcntl(fd, F_SETFD, fdflags | FD_CLOEXEC);
    return fd;
}
// Resolve argv[0] against PATH (env-provided or inherited or the
// confstr default) in the parent so a missing executable is a
// synchronous ENOENT, like Bun.spawn / Deno.Command.
static char *resolve_exe(const char *cmd, const char *path_env,
                         int *err_out) {
    if (strchr(cmd, '/')) {
        if (access(cmd, X_OK) == 0) return strdup(cmd);
        *err_out = errno;
        return NULL;
    }
    const char *path = path_env ? path_env : "/bin:/usr/bin";
    const char *p = path;
    int saw_eacces = 0;
    for (;;) {
        const char *colon = strchr(p, ':');
        long dirn = colon ? colon - p : (long)strlen(p);
        char cand[4096];
        if (dirn == 0) {
            snprintf(cand, sizeof cand, "./%s", cmd);
        } else {
            if (dirn > 3800) dirn = 3800;
            snprintf(cand, sizeof cand, "%.*s/%s", (int)dirn, p, cmd);
        }
        if (access(cand, X_OK) == 0) return strdup(cand);
        if (errno == EACCES) saw_eacces = 1;
        if (!colon) break;
        p = colon + 1;
    }
    *err_out = saw_eacces ? EACCES : ENOENT;
    return NULL;
}

static long spawn_start(const char *b, long bn) {
    long meta_n = 0;
    unsigned char *meta_raw = b64_decode(b, bn, &meta_n);
    if (!meta_raw) return -ENOMEM;
    jread j = { (const char *)meta_raw,
                (const char *)meta_raw + meta_n };
    char **cmd = NULL;
    long cmd_n = 0, cmd_cap = 0;
    char **env_kv = NULL;   // "K=V" strings
    long env_n = 0, env_cap = 0;
    int have_env = 0;
    char *cwd = NULL;
    long mode_in = 0, mode_out = 0, mode_err = 0;
    int bad = 0;
    if (!jr_expect(&j, '{')) bad = 1;
    while (!bad) {
        char *key = NULL;
        int r = jr_key(&j, &key);
        if (r == 0) break;
        if (r < 0) { bad = 1; break; }
        if (strcmp(key, "cmd") == 0) {
            if (!jr_expect(&j, '[')) bad = 1;
            while (!bad) {
                jr_ws(&j);
                if (jr_expect(&j, ']')) break;
                if (cmd_n > 0 && !jr_expect(&j, ',')) { bad = 1; break; }
                char *arg = jr_b64_string(&j);
                if (!arg) { bad = 1; break; }
                if (cmd_n == cmd_cap) {
                    cmd_cap = cmd_cap ? cmd_cap * 2 : 8;
                    cmd = realloc(cmd, (size_t)(cmd_cap + 1) *
                                        sizeof(char *));
                }
                cmd[cmd_n++] = arg;
            }
        } else if (strcmp(key, "env") == 0) {
            if (jr_is_null(&j)) {
                have_env = 0;
            } else {
                have_env = 1;
                if (!jr_expect(&j, '[')) bad = 1;
                while (!bad) {
                    jr_ws(&j);
                    if (jr_expect(&j, ']')) break;
                    if (env_n > 0 && !jr_expect(&j, ',')) {
                        bad = 1; break;
                    }
                    if (!jr_expect(&j, '[')) { bad = 1; break; }
                    char *k = jr_b64_string(&j);
                    if (!k || !jr_expect(&j, ',')) {
                        free(k); bad = 1; break;
                    }
                    char *v = jr_b64_string(&j);
                    if (!v || !jr_expect(&j, ']')) {
                        free(k); free(v); bad = 1; break;
                    }
                    hbuf kv = {0};
                    hbuf_lit(&kv, k);
                    hbuf_lit(&kv, "=");
                    hbuf_lit(&kv, v);
                    free(k); free(v);
                    if (env_n == env_cap) {
                        env_cap = env_cap ? env_cap * 2 : 16;
                        env_kv = realloc(env_kv,
                            (size_t)(env_cap + 1) * sizeof(char *));
                    }
                    env_kv[env_n++] = kv.p;
                }
            }
        } else if (strcmp(key, "cwd") == 0) {
            if (!jr_is_null(&j)) cwd = jr_b64_string(&j);
        } else if (strcmp(key, "stdin") == 0) {
            mode_in = jr_number(&j);
        } else if (strcmp(key, "stdout") == 0) {
            mode_out = jr_number(&j);
        } else if (strcmp(key, "stderr") == 0) {
            mode_err = jr_number(&j);
        } else {
            bad = 1;
        }
        free(key);
    }
    free(meta_raw);
    if (bad || cmd_n == 0) {
        free_strv(cmd, cmd_n);
        free_strv(env_kv, env_n);
        free(cwd);
        return -EINVAL;
    }
    cmd[cmd_n] = NULL;
    if (have_env) env_kv[env_n] = NULL;
    // PATH for resolution: from the provided env when present.
    const char *path_env = NULL;
    if (have_env) {
        for (long i = 0; i < env_n; i++)
            if (strncmp(env_kv[i], "PATH=", 5) == 0)
                path_env = env_kv[i] + 5;
    } else {
        path_env = getenv("PATH");
    }
    int resolve_err = 0;
    char *exe = resolve_exe(cmd[0], path_env, &resolve_err);
    if (!exe) {
        free_strv(cmd, cmd_n);
        free_strv(env_kv, env_n);
        free(cwd);
        return -resolve_err;
    }
    int slot_id = -1;
    for (int i = 0; i < TOK_SPAWN_SLOTS; i++)
        if (!spawn_slots[i].used) { slot_id = i; break; }
    if (slot_id < 0) {
        free(exe);
        free_strv(cmd, cmd_n);
        free_strv(env_kv, env_n);
        free(cwd);
        return -EAGAIN;
    }
    int in_pipe[2] = {-1, -1}, out_pipe[2] = {-1, -1},
        err_pipe[2] = {-1, -1}, x_pipe[2] = {-1, -1};
    if ((mode_in == 1 && pipe(in_pipe) != 0) ||
        (mode_out == 1 && pipe(out_pipe) != 0) ||
        (mode_err == 1 && pipe(err_pipe) != 0) ||
        pipe(x_pipe) != 0) {
        int e = errno;
        int fds[8] = {in_pipe[0], in_pipe[1], out_pipe[0],
                      out_pipe[1], err_pipe[0], err_pipe[1],
                      x_pipe[0], x_pipe[1]};
        for (int i = 0; i < 8; i++) if (fds[i] >= 0) close(fds[i]);
        free(exe);
        free_strv(cmd, cmd_n);
        free_strv(env_kv, env_n);
        free(cwd);
        return -e;
    }
    // Writing to a dead child's stdin must be EPIPE, not death.
    signal(SIGPIPE, SIG_IGN);
    fflush(stdout);
    fflush(stderr);
    pid_t pid = fork();
    if (pid < 0) {
        int e = errno;
        int fds[8] = {in_pipe[0], in_pipe[1], out_pipe[0],
                      out_pipe[1], err_pipe[0], err_pipe[1],
                      x_pipe[0], x_pipe[1]};
        for (int i = 0; i < 8; i++) if (fds[i] >= 0) close(fds[i]);
        free(exe);
        free_strv(cmd, cmd_n);
        free_strv(env_kv, env_n);
        free(cwd);
        return -e;
    }
    if (pid == 0) {
        // child
        close(x_pipe[0]);
        int xflags = fcntl(x_pipe[1], F_GETFD, 0);
        if (xflags >= 0)
            fcntl(x_pipe[1], F_SETFD, xflags | FD_CLOEXEC);
        if (cwd && chdir(cwd) != 0) {
            int e = errno;
            ssize_t w = write(x_pipe[1], &e, sizeof e);
            (void)w;
            _exit(127);
        }
        int devnull = open("/dev/null", O_RDWR);
        if (mode_in == 1) { dup2(in_pipe[0], 0); }
        else if (mode_in == 2 && devnull >= 0) dup2(devnull, 0);
        if (mode_out == 1) { dup2(out_pipe[1], 1); }
        else if (mode_out == 2 && devnull >= 0) dup2(devnull, 1);
        if (mode_err == 1) { dup2(err_pipe[1], 2); }
        else if (mode_err == 2 && devnull >= 0) dup2(devnull, 2);
        int fds[7] = {in_pipe[0], in_pipe[1], out_pipe[0],
                      out_pipe[1], err_pipe[0], err_pipe[1], devnull};
        for (int i = 0; i < 7; i++) if (fds[i] > 2) close(fds[i]);
        signal(SIGPIPE, SIG_DFL);
        if (have_env) execve(exe, cmd, env_kv);
        else execv(exe, cmd);
        if (errno == ENOEXEC) {
            // shell-script fallback, like execvp
            char **sh_cmd = malloc((size_t)(cmd_n + 3) *
                                   sizeof(char *));
            if (sh_cmd) {
                sh_cmd[0] = "/bin/sh";
                sh_cmd[1] = exe;
                for (long i = 1; i < cmd_n; i++)
                    sh_cmd[i + 1] = cmd[i];
                sh_cmd[cmd_n + 1] = NULL;
                if (have_env) execve("/bin/sh", sh_cmd, env_kv);
                else execv("/bin/sh", sh_cmd);
            }
        }
        int e = errno;
        ssize_t w = write(x_pipe[1], &e, sizeof e);
        (void)w;
        _exit(127);
    }
    // parent
    close(x_pipe[1]);
    if (in_pipe[0] >= 0) close(in_pipe[0]);
    if (out_pipe[1] >= 0) close(out_pipe[1]);
    if (err_pipe[1] >= 0) close(err_pipe[1]);
    int child_err = 0;
    long got = 0;
    char *ep = (char *)&child_err;
    while (got < (long)sizeof child_err) {
        ssize_t r = read(x_pipe[0], ep + got,
                         sizeof child_err - (size_t)got);
        if (r == 0) break;  // EOF: exec succeeded
        if (r < 0) {
            if (errno == EINTR) continue;
            break;
        }
        got += r;
    }
    close(x_pipe[0]);
    free(exe);
    free_strv(cmd, cmd_n);
    free_strv(env_kv, env_n);
    free(cwd);
    if (got == (long)sizeof child_err && child_err != 0) {
        int status;
        while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {}
        if (in_pipe[1] >= 0) close(in_pipe[1]);
        if (out_pipe[0] >= 0) close(out_pipe[0]);
        if (err_pipe[0] >= 0) close(err_pipe[0]);
        return -child_err;
    }
    spawn_slot *s = &spawn_slots[slot_id];
    memset(s, 0, sizeof *s);
    s->used = 1;
    s->pid = pid;
    s->stdin_fd = in_pipe[1] >= 0
        ? set_nonblock_cloexec(in_pipe[1]) : -1;
    s->stdout_fd = out_pipe[0] >= 0
        ? set_nonblock_cloexec(out_pipe[0]) : -1;
    s->stderr_fd = err_pipe[0] >= 0
        ? set_nonblock_cloexec(err_pipe[0]) : -1;
    return slot_id;
}

static void spawn_flush_stdin(spawn_slot *s) {
    if (s->stdin_fd < 0) return;
    while (s->stdin_off < s->stdin_buf.n) {
        ssize_t w = write(s->stdin_fd,
                          s->stdin_buf.p + s->stdin_off,
                          (size_t)(s->stdin_buf.n - s->stdin_off));
        if (w > 0) { s->stdin_off += w; continue; }
        if (w < 0 && errno == EINTR) continue;
        break;  // EAGAIN / EPIPE: retry on next poll or give up
    }
    if (s->stdin_off >= s->stdin_buf.n) {
        s->stdin_buf.n = 0;
        s->stdin_off = 0;
        if (s->stdin_buf.p) s->stdin_buf.p[0] = 0;
        if (s->stdin_closed) {
            close(s->stdin_fd);
            s->stdin_fd = -1;
        }
    }
}
static long spawn_poll(long id, char *out, long cap) {
    if (id < 0 || id >= TOK_SPAWN_SLOTS) return -1;
    spawn_slot *s = &spawn_slots[id];
    if (!s->used) return -1;
    if (s->pending) {
        long r = host_copy_n(s->pending, s->pending_n, out, cap);
        if (cap >= s->pending_n) {
            free(s->pending);
            s->pending = NULL;
            s->pending_n = 0;
        }
        return r;
    }
    spawn_flush_stdin(s);
    hbuf out_data = {0}, err_data = {0};
    int fds[2] = {s->stdout_fd, s->stderr_fd};
    hbuf *datas[2] = {&out_data, &err_data};
    for (int k = 0; k < 2; k++) {
        if (fds[k] < 0) continue;
        char chunk[65536];
        while (datas[k]->n < 262144) {
            ssize_t r = read(fds[k], chunk, sizeof chunk);
            if (r > 0) {
                hbuf_put(datas[k], chunk, r);
                continue;
            }
            if (r == 0) {
                close(fds[k]);
                if (k == 0) s->stdout_fd = -1;
                else s->stderr_fd = -1;
            }
            break;
        }
    }
    if (!s->exited) {
        int status;
        pid_t r = waitpid(s->pid, &status, WNOHANG);
        if (r == s->pid) {
            s->exited = 1;
            if (WIFEXITED(status)) {
                s->code = WEXITSTATUS(status);
                s->signal_no = 0;
            } else if (WIFSIGNALED(status)) {
                s->signal_no = WTERMSIG(status);
                s->code = 128 + s->signal_no;
            }
        } else if (r < 0 && errno == ECHILD) {
            s->exited = 1;
            s->code = 0;
        }
    }
    // Only report exited once both pipes are drained to EOF, so
    // no output is lost after the exit notification. A grandchild
    // holding a pipe open can delay this; bounded by the pipe
    // closing when the last writer exits (documented partial).
    int drained = s->stdout_fd < 0 && s->stderr_fd < 0;
    hbuf hb = {0};
    char num[160];
    snprintf(num, sizeof num,
             "{\"pid\":%ld,\"exited\":%d,\"code\":%d,\"signal\":%d,"
             "\"stdout\":",
             (long)s->pid, (s->exited && drained) ? 1 : 0,
             s->code, s->signal_no);
    hbuf_lit(&hb, num);
    hbuf_b64_json(&hb, out_data.p ? out_data.p : "", out_data.n);
    hbuf_lit(&hb, ",\"stderr\":");
    hbuf_b64_json(&hb, err_data.p ? err_data.p : "", err_data.n);
    hbuf_lit(&hb, "}");
    free(out_data.p);
    free(err_data.p);
    s->pending = hb.p;
    s->pending_n = hb.n;
    long r = host_copy_n(s->pending, s->pending_n, out, cap);
    if (cap >= s->pending_n) {
        free(s->pending);
        s->pending = NULL;
        s->pending_n = 0;
    }
    return r;
}

// -- localhost HTTP server --
#define TOK_SERVE_SLOTS 16
#define TOK_SERVE_CONNS 64
typedef struct {
    int used;
    int listen_fd;
    long port;
    char hostname[256];
    long next_req;
    struct { int fd; long req; } conns[TOK_SERVE_CONNS];
    char *pending;
    long pending_n;
} serve_slot;
static serve_slot serve_slots[TOK_SERVE_SLOTS];

static long serve_start(const char *b, long bn, char *out, long cap) {
    long meta_n = 0;
    unsigned char *meta_raw = b64_decode(b, bn, &meta_n);
    if (!meta_raw) return json_error(ENOMEM, out, cap);
    jread j = { (const char *)meta_raw,
                (const char *)meta_raw + meta_n };
    char *host_name = NULL;
    long port = 0;
    if (jr_expect(&j, '{')) {
        for (;;) {
            char *key = NULL;
            int r = jr_key(&j, &key);
            if (r <= 0) break;
            if (strcmp(key, "host") == 0)
                host_name = jr_b64_string(&j);
            else if (strcmp(key, "port") == 0)
                port = jr_number(&j);
            free(key);
        }
    }
    free(meta_raw);
    if (!host_name) host_name = strdup("127.0.0.1");
    int slot_id = -1;
    for (int i = 0; i < TOK_SERVE_SLOTS; i++)
        if (!serve_slots[i].used) { slot_id = i; break; }
    if (slot_id < 0) {
        free(host_name);
        return json_error(EAGAIN, out, cap);
    }
    struct addrinfo hints;
    memset(&hints, 0, sizeof hints);
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_flags = AI_PASSIVE;
    char port_str[16];
    snprintf(port_str, sizeof port_str, "%ld", port);
    struct addrinfo *res = NULL;
    const char *node = host_name;
    if (strcmp(host_name, "0.0.0.0") == 0 ||
        strcmp(host_name, "::") == 0 ||
        host_name[0] == 0)
        node = NULL;
    int gai = getaddrinfo(node, port_str, &hints, &res);
    if (gai != 0 || !res) {
        free(host_name);
        if (res) freeaddrinfo(res);
        return json_error(EADDRNOTAVAIL, out, cap);
    }
    int fd = -1;
    int bind_err = EADDRNOTAVAIL;
    for (struct addrinfo *ai = res; ai; ai = ai->ai_next) {
        fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
        if (fd < 0) { bind_err = errno; continue; }
        int one = 1;
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
        if (ai->ai_family == AF_INET6) {
            int v6only = 0;
            setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY,
                       &v6only, sizeof v6only);
        }
        if (bind(fd, ai->ai_addr, ai->ai_addrlen) == 0 &&
            listen(fd, 128) == 0)
            break;
        bind_err = errno;
        close(fd);
        fd = -1;
    }
    freeaddrinfo(res);
    if (fd < 0) {
        free(host_name);
        return json_error(bind_err, out, cap);
    }
    struct sockaddr_storage ss;
    socklen_t ss_len = sizeof ss;
    long actual_port = port;
    if (getsockname(fd, (struct sockaddr *)&ss, &ss_len) == 0) {
        if (ss.ss_family == AF_INET)
            actual_port = ntohs(((struct sockaddr_in *)&ss)->sin_port);
        else if (ss.ss_family == AF_INET6)
            actual_port =
                ntohs(((struct sockaddr_in6 *)&ss)->sin6_port);
    }
    set_nonblock_cloexec(fd);
    serve_slot *s = &serve_slots[slot_id];
    memset(s, 0, sizeof *s);
    s->used = 1;
    s->listen_fd = fd;
    s->port = actual_port;
    snprintf(s->hostname, sizeof s->hostname, "%s",
             node ? host_name : "0.0.0.0");
    for (int i = 0; i < TOK_SERVE_CONNS; i++) s->conns[i].fd = -1;
    free(host_name);
    hbuf hb = {0};
    char num[64];
    snprintf(num, sizeof num, "{\"id\":%d,\"port\":%ld,\"hostname\":",
             slot_id, actual_port);
    hbuf_lit(&hb, num);
    hbuf_b64_json(&hb, s->hostname, (long)strlen(s->hostname));
    hbuf_lit(&hb, "}");
    return json_out(&hb, out, cap);
}

// Read one HTTP request from a freshly accepted connection.
// Localhost-shaped: waits up to ~2s for the full request
// (headers + Content-Length / chunked body), then gives up.
static int serve_read_request(int fd, hbuf *raw) {
    long deadline_ms = 2000;
    struct timespec start;
    clock_gettime(CLOCK_MONOTONIC, &start);
    long header_end = -1;
    long content_length = -1;
    int chunked = 0;
    for (;;) {
        if (header_end < 0) {
            // find \r\n\r\n
            for (long i = 0; i + 3 < raw->n; i++) {
                if (memcmp(raw->p + i, "\r\n\r\n", 4) == 0) {
                    header_end = i + 4;
                    break;
                }
            }
            if (header_end >= 0) {
                // scan headers for length / chunked / expect
                char *headers = strndup(raw->p, (size_t)header_end);
                if (headers) {
                    char *save = NULL;
                    char *line = strtok_r(headers, "\r\n", &save);
                    while (line) {
                        if (strncasecmp(line, "content-length:", 15)
                                == 0)
                            content_length = atol(line + 15);
                        else if (strncasecmp(line,
                                "transfer-encoding:", 18) == 0 &&
                                strcasestr(line, "chunked"))
                            chunked = 1;
                        else if (strncasecmp(line, "expect:", 7) == 0 &&
                                 strcasestr(line, "100-continue")) {
                            const char *cont =
                                "HTTP/1.1 100 Continue\r\n\r\n";
                            ssize_t w = send(fd, cont, strlen(cont),
                                             MSG_NOSIGNAL);
                            (void)w;
                        }
                        line = strtok_r(NULL, "\r\n", &save);
                    }
                    free(headers);
                }
            }
        }
        if (header_end >= 0) {
            if (chunked) {
                if (raw->n >= header_end + 5 &&
                    memcmp(raw->p + raw->n - 5, "0\r\n\r\n", 5) == 0)
                    return 1;
                // also accept a terminal chunk without trailers
                // already covered above; keep reading otherwise
            } else if (content_length <= 0) {
                return 1;
            } else if (raw->n - header_end >= content_length) {
                return 1;
            }
        }
        struct timespec now;
        clock_gettime(CLOCK_MONOTONIC, &now);
        long elapsed = (now.tv_sec - start.tv_sec) * 1000 +
                       (now.tv_nsec - start.tv_nsec) / 1000000;
        if (elapsed > deadline_ms) return 0;
        struct pollfd pfd = { fd, POLLIN, 0 };
        int pr = poll(&pfd, 1, 100);
        if (pr < 0) {
            if (errno == EINTR) continue;
            return 0;
        }
        if (pr == 0) continue;
        char chunk[65536];
        ssize_t r = recv(fd, chunk, sizeof chunk, 0);
        if (r == 0) return header_end >= 0;
        if (r < 0) {
            if (errno == EINTR) continue;
            return 0;
        }
        if (!hbuf_put(raw, chunk, r)) return 0;
        if (raw->n > 64L * 1024 * 1024) return 0;
    }
}

static long serve_poll(long id, char *out, long cap) {
    if (id < 0 || id >= TOK_SERVE_SLOTS) return -1;
    serve_slot *s = &serve_slots[id];
    if (!s->used) return -1;
    if (s->pending) {
        long r = host_copy_n(s->pending, s->pending_n, out, cap);
        if (cap >= s->pending_n) {
            free(s->pending);
            s->pending = NULL;
            s->pending_n = 0;
        }
        return r;
    }
    struct sockaddr_storage ss;
    socklen_t ss_len = sizeof ss;
    int fd = accept(s->listen_fd, (struct sockaddr *)&ss, &ss_len);
    if (fd < 0) {
        return host_copy_n("{\"none\":1}", 10, out, cap);
    }
    char remote[128] = "";
    long remote_port = 0;
    if (ss.ss_family == AF_INET) {
        struct sockaddr_in *sin = (void *)&ss;
        inet_ntop(AF_INET, &sin->sin_addr, remote, sizeof remote);
        remote_port = ntohs(sin->sin_port);
    } else if (ss.ss_family == AF_INET6) {
        struct sockaddr_in6 *sin6 = (void *)&ss;
        inet_ntop(AF_INET6, &sin6->sin6_addr, remote, sizeof remote);
        remote_port = ntohs(sin6->sin6_port);
    }
    hbuf raw = {0};
    if (!serve_read_request(fd, &raw)) {
        close(fd);
        free(raw.p);
        return host_copy_n("{\"none\":1}", 10, out, cap);
    }
    // request line
    char method[32] = "";
    char *path = NULL;
    long header_end = -1;
    for (long i = 0; i + 3 < raw.n; i++) {
        if (memcmp(raw.p + i, "\r\n\r\n", 4) == 0) {
            header_end = i + 4;
            break;
        }
    }
    if (header_end < 0) {
        close(fd);
        free(raw.p);
        return host_copy_n("{\"none\":1}", 10, out, cap);
    }
    {
        char *line_end = strstr(raw.p, "\r\n");
        long line_n = line_end ? line_end - raw.p : header_end;
        char *line = strndup(raw.p, (size_t)line_n);
        char *sp1 = line ? strchr(line, ' ') : NULL;
        char *sp2 = sp1 ? strchr(sp1 + 1, ' ') : NULL;
        if (sp1 && sp2) {
            long mn = sp1 - line;
            if (mn > 30) mn = 30;
            memcpy(method, line, (size_t)mn);
            method[mn] = 0;
            path = strndup(sp1 + 1, (size_t)(sp2 - sp1 - 1));
        }
        free(line);
    }
    if (!path) path = strdup("/");
    // headers + body
    hbuf hb = {0};
    long req_id = ++s->next_req;
    int conn_slot = -1;
    for (int i = 0; i < TOK_SERVE_CONNS; i++)
        if (s->conns[i].fd < 0) { conn_slot = i; break; }
    if (conn_slot < 0) {
        close(fd);
        free(path);
        free(raw.p);
        return host_copy_n("{\"none\":1}", 10, out, cap);
    }
    s->conns[conn_slot].fd = fd;
    s->conns[conn_slot].req = req_id;
    char num[128];
    snprintf(num, sizeof num, "{\"req\":%ld,\"method\":", req_id);
    hbuf_lit(&hb, num);
    hbuf_json_str(&hb, method, (long)strlen(method));
    hbuf_lit(&hb, ",\"path\":");
    hbuf_b64_json(&hb, path, (long)strlen(path));
    hbuf_lit(&hb, ",\"headers\":[");
    long content_length = -1;
    int chunked = 0;
    {
        char *headers = strndup(raw.p, (size_t)header_end);
        int first = 1;
        if (headers) {
            char *save = NULL;
            char *line = strtok_r(headers, "\r\n", &save);
            int first_line = 1;
            while (line) {
                if (first_line) {
                    first_line = 0;
                    line = strtok_r(NULL, "\r\n", &save);
                    continue;
                }
                char *colon = strchr(line, ':');
                if (colon) {
                    char *value = colon + 1;
                    while (*value == ' ' || *value == '\t') value++;
                    if (strncasecmp(line, "content-length:", 15) == 0)
                        content_length = atol(value);
                    if (strncasecmp(line, "transfer-encoding:", 18)
                            == 0 && strcasestr(value, "chunked"))
                        chunked = 1;
                    if (!first) hbuf_lit(&hb, ",");
                    first = 0;
                    hbuf_lit(&hb, "[");
                    hbuf_b64_json(&hb, line, colon - line);
                    hbuf_lit(&hb, ",");
                    hbuf_b64_json(&hb, value, (long)strlen(value));
                    hbuf_lit(&hb, "]");
                }
                line = strtok_r(NULL, "\r\n", &save);
            }
            free(headers);
        }
    }
    hbuf_lit(&hb, "],\"body\":");
    hbuf body = {0};
    if (chunked) {
        long pos = header_end;
        while (pos < raw.n) {
            char *line_end = strstr(raw.p + pos, "\r\n");
            if (!line_end) break;
            long size = strtol(raw.p + pos, NULL, 16);
            pos = (line_end - raw.p) + 2;
            if (size <= 0) break;
            if (pos + size > raw.n) size = raw.n - pos;
            hbuf_put(&body, raw.p + pos, size);
            pos += size + 2;  // chunk + CRLF
        }
    } else if (content_length > 0) {
        long avail = raw.n - header_end;
        long take = content_length < avail ? content_length : avail;
        hbuf_put(&body, raw.p + header_end, take);
    }
    hbuf_b64_json(&hb, body.p ? body.p : "", body.n);
    free(body.p);
    snprintf(num, sizeof num, ",\"remote\":");
    hbuf_lit(&hb, num);
    hbuf_b64_json(&hb, remote, (long)strlen(remote));
    snprintf(num, sizeof num, ",\"remotePort\":%ld}", remote_port);
    hbuf_lit(&hb, num);
    free(path);
    free(raw.p);
    s->pending = hb.p;
    s->pending_n = hb.n;
    long r = host_copy_n(s->pending, s->pending_n, out, cap);
    if (cap >= s->pending_n) {
        free(s->pending);
        s->pending = NULL;
        s->pending_n = 0;
    }
    return r;
}

static long serve_respond(long id, const char *b, long bn,
                          const char *c, long cn) {
    if (id < 0 || id >= TOK_SERVE_SLOTS) return -EINVAL;
    serve_slot *s = &serve_slots[id];
    if (!s->used) return -EINVAL;
    long meta_n = 0;
    unsigned char *meta_raw = b64_decode(b, bn, &meta_n);
    if (!meta_raw) return -ENOMEM;
    jread j = { (const char *)meta_raw,
                (const char *)meta_raw + meta_n };
    long req_id = -1, status = 200;
    char *status_text = NULL;
    char **hdr_kv = NULL;
    long hdr_n = 0, hdr_cap = 0;
    if (jr_expect(&j, '{')) {
        for (;;) {
            char *key = NULL;
            int r = jr_key(&j, &key);
            if (r <= 0) break;
            if (strcmp(key, "req") == 0) {
                req_id = jr_number(&j);
            } else if (strcmp(key, "status") == 0) {
                status = jr_number(&j);
            } else if (strcmp(key, "statusText") == 0) {
                status_text = jr_b64_string(&j);
            } else if (strcmp(key, "headers") == 0) {
                if (jr_expect(&j, '[')) {
                    for (;;) {
                        jr_ws(&j);
                        if (jr_expect(&j, ']')) break;
                        if (hdr_n > 0) jr_expect(&j, ',');
                        if (!jr_expect(&j, '[')) break;
                        char *k = jr_b64_string(&j);
                        jr_expect(&j, ',');
                        char *v = jr_b64_string(&j);
                        jr_expect(&j, ']');
                        if (!k || !v) { free(k); free(v); break; }
                        if (hdr_n == hdr_cap) {
                            hdr_cap = hdr_cap ? hdr_cap * 2 : 8;
                            hdr_kv = realloc(hdr_kv,
                                (size_t)(hdr_cap * 2) *
                                sizeof(char *));
                        }
                        hdr_kv[hdr_n * 2] = k;
                        hdr_kv[hdr_n * 2 + 1] = v;
                        hdr_n++;
                    }
                }
            }
            free(key);
        }
    }
    free(meta_raw);
    int conn_slot = -1;
    for (int i = 0; i < TOK_SERVE_CONNS; i++)
        if (s->conns[i].fd >= 0 && s->conns[i].req == req_id)
            conn_slot = i;
    if (conn_slot < 0) {
        free(status_text);
        free_strv(hdr_kv, hdr_n * 2);
        return -EINVAL;
    }
    int fd = s->conns[conn_slot].fd;
    s->conns[conn_slot].fd = -1;
    long body_n = 0;
    unsigned char *body = b64_decode(c, cn, &body_n);
    hbuf resp = {0};
    char line[512];
    snprintf(line, sizeof line, "HTTP/1.1 %ld %s\r\n", status,
             status_text && status_text[0] ? status_text : "OK");
    hbuf_lit(&resp, line);
    for (long i = 0; i < hdr_n; i++) {
        const char *k = hdr_kv[i * 2];
        if (strcasecmp(k, "content-length") == 0 ||
            strcasecmp(k, "connection") == 0 ||
            strcasecmp(k, "transfer-encoding") == 0)
            continue;
        hbuf_lit(&resp, k);
        hbuf_lit(&resp, ": ");
        hbuf_lit(&resp, hdr_kv[i * 2 + 1]);
        hbuf_lit(&resp, "\r\n");
    }
    snprintf(line, sizeof line,
             "content-length: %ld\r\nconnection: close\r\n\r\n",
             body_n);
    hbuf_lit(&resp, line);
    if (body_n > 0) hbuf_put(&resp, body, body_n);
    long done = 0;
    int send_err = 0;
    while (done < resp.n) {
        ssize_t w = send(fd, resp.p + done, (size_t)(resp.n - done),
                         MSG_NOSIGNAL);
        if (w > 0) { done += w; continue; }
        if (w < 0 && errno == EINTR) continue;
        send_err = errno ? errno : EIO;
        break;
    }
    close(fd);
    free(resp.p);
    free(body);
    free(status_text);
    free_strv(hdr_kv, hdr_n * 2);
    return send_err ? -send_err : 0;
}


// -- raw TCP (rounds 143/145: WebSocket client + node:net) --
// Ops 9091..9095. Slots are listeners or connections; poll is
// non-blocking and its JSON is cached until copied out whole
// (same idempotent-poll pattern as spawn/serve).
//   9091 tcp_connect b=b64(meta {host:b64,port}) ->
//        JSON {id,localPort,remote:b64,remotePort} or {error}
//   9092 tcp_listen  b=b64(meta {host:b64,port}) ->
//        JSON {id,port,hostname:b64} or {error}
//   9093 tcp_poll a=id -> JSON {none:1} |
//        {accepted:id,remote:b64,remotePort,localPort} |
//        {data:b64} | {eof:1} | {error:errno}
//   9094 tcp_write a=id b=b64(data) -> bytes sent or -errno
//   9095 tcp_close a=id b="0" close / "1" shutdown-write -> 0
#define TOK_TCP_SLOTS 128
typedef struct {
    int used;
    int is_listener;
    int fd;
    long port;
    char hostname[256];
    char *pending;
    long pending_n;
} tcp_slot;
static tcp_slot tcp_slots[TOK_TCP_SLOTS];

static int tcp_alloc_slot(void) {
    for (int i = 0; i < TOK_TCP_SLOTS; i++)
        if (!tcp_slots[i].used) return i;
    return -1;
}
static void tcp_sockaddr_info(struct sockaddr_storage *ss,
                              char *ip, long ip_cap, long *port) {
    ip[0] = 0;
    *port = 0;
    if (ss->ss_family == AF_INET) {
        struct sockaddr_in *sin = (void *)ss;
        inet_ntop(AF_INET, &sin->sin_addr, ip, (socklen_t)ip_cap);
        *port = ntohs(sin->sin_port);
    } else if (ss->ss_family == AF_INET6) {
        struct sockaddr_in6 *sin6 = (void *)ss;
        inet_ntop(AF_INET6, &sin6->sin6_addr, ip, (socklen_t)ip_cap);
        *port = ntohs(sin6->sin6_port);
    }
}
static int tcp_parse_meta(const char *b, long bn,
                          char **host_out, long *port_out) {
    long meta_n = 0;
    unsigned char *meta_raw = b64_decode(b, bn, &meta_n);
    if (!meta_raw) return 0;
    jread j = { (const char *)meta_raw,
                (const char *)meta_raw + meta_n };
    char *host_name = NULL;
    long port = 0;
    if (jr_expect(&j, '{')) {
        for (;;) {
            char *key = NULL;
            int r = jr_key(&j, &key);
            if (r <= 0) break;
            if (strcmp(key, "host") == 0)
                host_name = jr_b64_string(&j);
            else if (strcmp(key, "port") == 0)
                port = jr_number(&j);
            free(key);
        }
    }
    free(meta_raw);
    *host_out = host_name;
    *port_out = port;
    return 1;
}
static long tcp_connect(const char *b, long bn, char *out, long cap) {
    char *host_name = NULL;
    long port = 0;
    if (!tcp_parse_meta(b, bn, &host_name, &port) || !host_name)
        return json_error(EINVAL, out, cap);
    int slot_id = tcp_alloc_slot();
    if (slot_id < 0) {
        free(host_name);
        return json_error(EAGAIN, out, cap);
    }
    struct addrinfo hints;
    memset(&hints, 0, sizeof hints);
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    char port_str[16];
    snprintf(port_str, sizeof port_str, "%ld", port);
    struct addrinfo *res = NULL;
    int gai = getaddrinfo(host_name, port_str, &hints, &res);
    if (gai != 0 || !res) {
        free(host_name);
        if (res) freeaddrinfo(res);
        return json_error(EADDRNOTAVAIL, out, cap);
    }
    int fd = -1;
    int conn_err = ECONNREFUSED;
    signal(SIGPIPE, SIG_IGN);
    for (struct addrinfo *ai = res; ai; ai = ai->ai_next) {
        fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
        if (fd < 0) { conn_err = errno; continue; }
        // bounded blocking connect (~5s) via nonblocking + poll
        int flags = fcntl(fd, F_GETFL, 0);
        if (flags >= 0) fcntl(fd, F_SETFL, flags | O_NONBLOCK);
        int r = connect(fd, ai->ai_addr, ai->ai_addrlen);
        if (r != 0 && errno == EINPROGRESS) {
            struct pollfd pfd = { fd, POLLOUT, 0 };
            int pr = poll(&pfd, 1, 5000);
            if (pr > 0) {
                int so_err = 0;
                socklen_t so_len = sizeof so_err;
                if (getsockopt(fd, SOL_SOCKET, SO_ERROR,
                               &so_err, &so_len) == 0 && so_err == 0)
                    r = 0;
                else {
                    conn_err = so_err ? so_err : ECONNREFUSED;
                    r = -1;
                }
            } else {
                conn_err = ETIMEDOUT;
                r = -1;
            }
        } else if (r != 0) {
            conn_err = errno;
        }
        if (r == 0) break;
        close(fd);
        fd = -1;
    }
    freeaddrinfo(res);
    if (fd < 0) {
        free(host_name);
        return json_error(conn_err, out, cap);
    }
    set_nonblock_cloexec(fd);
    struct sockaddr_storage ss;
    socklen_t ss_len = sizeof ss;
    char remote[128] = "";
    long remote_port = port, local_port = 0;
    if (getpeername(fd, (struct sockaddr *)&ss, &ss_len) == 0)
        tcp_sockaddr_info(&ss, remote, sizeof remote, &remote_port);
    ss_len = sizeof ss;
    char local_ip[128] = "";
    if (getsockname(fd, (struct sockaddr *)&ss, &ss_len) == 0)
        tcp_sockaddr_info(&ss, local_ip, sizeof local_ip, &local_port);
    tcp_slot *s = &tcp_slots[slot_id];
    memset(s, 0, sizeof *s);
    s->used = 1;
    s->is_listener = 0;
    s->fd = fd;
    s->port = local_port;
    snprintf(s->hostname, sizeof s->hostname, "%s", local_ip);
    free(host_name);
    hbuf hb = {0};
    char num[128];
    snprintf(num, sizeof num,
             "{\"id\":%d,\"localPort\":%ld,\"localAddress\":",
             slot_id, local_port);
    hbuf_lit(&hb, num);
    hbuf_b64_json(&hb, local_ip, (long)strlen(local_ip));
    hbuf_lit(&hb, ",\"remote\":");
    hbuf_b64_json(&hb, remote, (long)strlen(remote));
    snprintf(num, sizeof num, ",\"remotePort\":%ld}", remote_port);
    hbuf_lit(&hb, num);
    return json_out(&hb, out, cap);
}
static long tcp_listen(const char *b, long bn, char *out, long cap) {
    char *host_name = NULL;
    long port = 0;
    if (!tcp_parse_meta(b, bn, &host_name, &port))
        return json_error(EINVAL, out, cap);
    if (!host_name) host_name = strdup("127.0.0.1");
    int slot_id = tcp_alloc_slot();
    if (slot_id < 0) {
        free(host_name);
        return json_error(EAGAIN, out, cap);
    }
    struct addrinfo hints;
    memset(&hints, 0, sizeof hints);
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_flags = AI_PASSIVE;
    char port_str[16];
    snprintf(port_str, sizeof port_str, "%ld", port);
    const char *node = host_name;
    if (strcmp(host_name, "0.0.0.0") == 0 ||
        strcmp(host_name, "::") == 0 || host_name[0] == 0)
        node = NULL;
    struct addrinfo *res = NULL;
    int gai = getaddrinfo(node, port_str, &hints, &res);
    if (gai != 0 || !res) {
        free(host_name);
        if (res) freeaddrinfo(res);
        return json_error(EADDRNOTAVAIL, out, cap);
    }
    int fd = -1;
    int bind_err = EADDRNOTAVAIL;
    for (struct addrinfo *ai = res; ai; ai = ai->ai_next) {
        fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
        if (fd < 0) { bind_err = errno; continue; }
        int one = 1;
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
        if (ai->ai_family == AF_INET6) {
            int v6only = 0;
            setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY,
                       &v6only, sizeof v6only);
        }
        if (bind(fd, ai->ai_addr, ai->ai_addrlen) == 0 &&
            listen(fd, 128) == 0)
            break;
        bind_err = errno;
        close(fd);
        fd = -1;
    }
    freeaddrinfo(res);
    if (fd < 0) {
        free(host_name);
        return json_error(bind_err, out, cap);
    }
    struct sockaddr_storage ss;
    socklen_t ss_len = sizeof ss;
    char bound_ip[128] = "";
    long actual_port = port;
    if (getsockname(fd, (struct sockaddr *)&ss, &ss_len) == 0)
        tcp_sockaddr_info(&ss, bound_ip, sizeof bound_ip, &actual_port);
    set_nonblock_cloexec(fd);
    signal(SIGPIPE, SIG_IGN);
    tcp_slot *s = &tcp_slots[slot_id];
    memset(s, 0, sizeof *s);
    s->used = 1;
    s->is_listener = 1;
    s->fd = fd;
    s->port = actual_port;
    snprintf(s->hostname, sizeof s->hostname, "%s",
             node ? host_name : "0.0.0.0");
    free(host_name);
    hbuf hb = {0};
    char num[96];
    snprintf(num, sizeof num, "{\"id\":%d,\"port\":%ld,\"hostname\":",
             slot_id, actual_port);
    hbuf_lit(&hb, num);
    hbuf_b64_json(&hb, s->hostname, (long)strlen(s->hostname));
    hbuf_lit(&hb, "}");
    return json_out(&hb, out, cap);
}
static long tcp_poll(long id, char *out, long cap) {
    if (id < 0 || id >= TOK_TCP_SLOTS) return -1;
    tcp_slot *s = &tcp_slots[id];
    if (!s->used) return -1;
    if (s->pending) {
        long r = host_copy_n(s->pending, s->pending_n, out, cap);
        if (cap >= s->pending_n) {
            free(s->pending);
            s->pending = NULL;
            s->pending_n = 0;
        }
        return r;
    }
    hbuf hb = {0};
    if (s->is_listener) {
        struct sockaddr_storage ss;
        socklen_t ss_len = sizeof ss;
        int fd = accept(s->fd, (struct sockaddr *)&ss, &ss_len);
        if (fd < 0) {
            if (errno == EAGAIN || errno == EWOULDBLOCK ||
                errno == EINTR)
                return host_copy_n("{\"none\":1}", 10, out, cap);
            char num[64];
            snprintf(num, sizeof num, "{\"error\":%d}", errno);
            return host_copy_n(num, (long)strlen(num), out, cap);
        }
        int slot_id = tcp_alloc_slot();
        if (slot_id < 0) {
            close(fd);
            return host_copy_n("{\"none\":1}", 10, out, cap);
        }
        set_nonblock_cloexec(fd);
        char remote[128] = "";
        long remote_port = 0;
        tcp_sockaddr_info(&ss, remote, sizeof remote, &remote_port);
        tcp_slot *conn = &tcp_slots[slot_id];
        memset(conn, 0, sizeof *conn);
        conn->used = 1;
        conn->is_listener = 0;
        conn->fd = fd;
        conn->port = s->port;
        snprintf(conn->hostname, sizeof conn->hostname, "%s",
                 s->hostname);
        char num[160];
        snprintf(num, sizeof num,
                 "{\"accepted\":%d,\"remote\":", slot_id);
        hbuf_lit(&hb, num);
        hbuf_b64_json(&hb, remote, (long)strlen(remote));
        snprintf(num, sizeof num,
                 ",\"remotePort\":%ld,\"localPort\":%ld}",
                 remote_port, s->port);
        hbuf_lit(&hb, num);
    } else {
        char chunk[65536];
        ssize_t r = recv(s->fd, chunk, sizeof chunk, 0);
        if (r > 0) {
            hbuf_lit(&hb, "{\"data\":");
            hbuf_b64_json(&hb, chunk, r);
            hbuf_lit(&hb, "}");
        } else if (r == 0) {
            hbuf_lit(&hb, "{\"eof\":1}");
        } else if (errno == EAGAIN || errno == EWOULDBLOCK ||
                   errno == EINTR) {
            return host_copy_n("{\"none\":1}", 10, out, cap);
        } else {
            char num[64];
            snprintf(num, sizeof num, "{\"error\":%d}", errno);
            hbuf_lit(&hb, num);
        }
    }
    s->pending = hb.p;
    s->pending_n = hb.n;
    long r = host_copy_n(s->pending, s->pending_n, out, cap);
    if (cap >= s->pending_n) {
        free(s->pending);
        s->pending = NULL;
        s->pending_n = 0;
    }
    return r;
}

// -- password hashing via dlopen'd libargon2 / libcrypt --
// Real interoperable hashes (Bun.password defaults: argon2id
// m=65536,t=2,p=1; bcrypt $2b$). When the library is absent the
// op returns -1 and JS throws an honest NotSupported error --
// never a home-grown format dressed as argon2/bcrypt.
typedef int (*argon2_hash_encoded_fn)(uint32_t, uint32_t, uint32_t,
    const void *, size_t, const void *, size_t, size_t,
    char *, size_t);
typedef int (*argon2_verify_fn)(const char *, const void *, size_t);
static void *password_lib(const char *name) {
    static void *argon2_lib = NULL;
    static void *crypt_lib = NULL;
    static int argon2_tried = 0, crypt_tried = 0;
    if (strcmp(name, "argon2") == 0) {
        if (!argon2_tried) {
            argon2_tried = 1;
            argon2_lib = dlopen("libargon2.so.1", RTLD_NOW);
            if (!argon2_lib)
                argon2_lib = dlopen("libargon2.so", RTLD_NOW);
        }
        return argon2_lib;
    }
    if (!crypt_tried) {
        crypt_tried = 1;
        crypt_lib = dlopen("libcrypt.so.1", RTLD_NOW);
        if (!crypt_lib) crypt_lib = dlopen("libcrypt.so", RTLD_NOW);
    }
    return crypt_lib;
}
static long meta_int(const char *meta, long meta_n, const char *key,
                     long fallback) {
    // meta is our own flat JSON: {"cost":10,...}
    char pat[64];
    snprintf(pat, sizeof pat, "\"%s\":", key);
    long pat_n = (long)strlen(pat);
    for (long i = 0; i + pat_n < meta_n; i++) {
        if (memcmp(meta + i, pat, (size_t)pat_n) == 0)
            return atol(meta + i + pat_n);
    }
    return fallback;
}
static long password_hash(const char *b, long bn, const char *c,
                          long cn, char *out, long cap) {
    long pw_n = 0;
    unsigned char *pw = b64_decode(b, bn, &pw_n);
    if (!pw) return -1;
    int is_bcrypt = cn > 0 && strstr(c, "\"bcrypt\"") != NULL;
    char encoded[512];
    encoded[0] = 0;
    int ok = 0;
    if (is_bcrypt) {
        void *lib = password_lib("crypt");
        if (lib) {
            typedef char *(*gensalt_fn)(const char *, unsigned long,
                const char *, int, char *, int);
            typedef char *(*crypt_r_fn)(const char *, const char *,
                                        void *);
            gensalt_fn gensalt =
                (gensalt_fn)dlsym(lib, "crypt_gensalt_rn");
            crypt_r_fn crypt_r_fn_p =
                (crypt_r_fn)dlsym(lib, "crypt_r");
            long cost = meta_int(c, cn, "cost", 10);
            if (cost < 4) cost = 4;
            if (cost > 31) cost = 31;
            char salt[128];
            if (gensalt && crypt_r_fn_p &&
                gensalt("$2b$", (unsigned long)cost, NULL, 0,
                        salt, (int)sizeof salt)) {
                void *data = calloc(1, 65536);
                char *pw_str = strndup((const char *)pw, (size_t)pw_n);
                char *result = data && pw_str
                    ? crypt_r_fn_p(pw_str, salt, data) : NULL;
                if (result && result[0] == '$') {
                    snprintf(encoded, sizeof encoded, "%s", result);
                    ok = 1;
                }
                free(data);
                free(pw_str);
            }
        }
    } else {
        void *lib = password_lib("argon2");
        if (lib) {
            argon2_hash_encoded_fn hash_encoded =
                (argon2_hash_encoded_fn)dlsym(
                    lib, "argon2id_hash_encoded");
            long memory = meta_int(c, cn, "memory", 65536);
            long time_cost = meta_int(c, cn, "time", 2);
            if (memory < 8) memory = 8;
            if (time_cost < 1) time_cost = 1;
            unsigned char salt[32];
            long got = 0;
            while (got < 32) {
                ssize_t r = getrandom(salt + got,
                                      (size_t)(32 - got), 0);
                if (r <= 0) break;
                got += r;
            }
            if (hash_encoded && got == 32 &&
                hash_encoded((uint32_t)time_cost,
                             (uint32_t)memory, 1,
                             pw, (size_t)pw_n,
                             salt, sizeof salt, 32,
                             encoded, sizeof encoded) == 0)
                ok = 1;
        }
    }
    free(pw);
    if (!ok) return -1;
    return host_copy_n(encoded, (long)strlen(encoded), out, cap);
}
static long password_verify(const char *b, long bn, const char *c,
                            long cn) {
    long pw_n = 0, hash_n = 0;
    unsigned char *pw = b64_decode(b, bn, &pw_n);
    unsigned char *hash = b64_decode(c, cn, &hash_n);
    if (!pw || !hash) { free(pw); free(hash); return -1; }
    char *hash_str = strndup((const char *)hash, (size_t)hash_n);
    free(hash);
    long result = -1;
    if (hash_str && strncmp(hash_str, "$argon2", 7) == 0) {
        void *lib = password_lib("argon2");
        const char *sym = strncmp(hash_str, "$argon2id$", 10) == 0
            ? "argon2id_verify"
            : strncmp(hash_str, "$argon2i$", 9) == 0
                ? "argon2i_verify" : "argon2d_verify";
        argon2_verify_fn verify = lib
            ? (argon2_verify_fn)dlsym(lib, sym) : NULL;
        if (verify)
            result = verify(hash_str, pw, (size_t)pw_n) == 0 ? 1 : 0;
    } else if (hash_str && hash_str[0] == '$' &&
               (hash_str[1] == '2')) {
        void *lib = password_lib("crypt");
        typedef char *(*crypt_r_fn)(const char *, const char *,
                                    void *);
        crypt_r_fn crypt_r_fn_p = lib
            ? (crypt_r_fn)dlsym(lib, "crypt_r") : NULL;
        if (crypt_r_fn_p) {
            void *data = calloc(1, 65536);
            char *pw_str = strndup((const char *)pw, (size_t)pw_n);
            char *computed = data && pw_str
                ? crypt_r_fn_p(pw_str, hash_str, data) : NULL;
            if (computed && computed[0] == '$')
                result = strcmp(computed, hash_str) == 0 ? 1 : 0;
            free(data);
            free(pw_str);
        }
    }
    free(hash_str);
    free(pw);
    return result;
}

// scrypt via dlopen'd libcrypto EVP_PBE_scrypt (round 155).
// Pure-JS scrypt is correct but far too slow in tok-js; when
// libcrypto is absent the op returns -1 and JS falls back.
static long scrypt_host(const char *b, long bn, const char *c, long cn,
                        char *out, long cap) {
    static void *crypto_lib = NULL;
    static int crypto_tried = 0;
    if (!crypto_tried) {
        crypto_tried = 1;
        crypto_lib = dlopen("libcrypto.so.3", RTLD_NOW);
        if (!crypto_lib) crypto_lib = dlopen("libcrypto.so", RTLD_NOW);
    }
    if (!crypto_lib) return -1;
    typedef int (*scrypt_fn)(const char *, size_t,
        const unsigned char *, size_t, uint64_t, uint64_t, uint64_t,
        uint64_t, unsigned char *, size_t);
    scrypt_fn fn = (scrypt_fn)dlsym(crypto_lib, "EVP_PBE_scrypt");
    if (!fn) return -1;
    long pw_n = 0;
    unsigned char *pw = b64_decode(b, bn, &pw_n);
    if (!pw) return -1;
    // meta: {"salt":"<b64>","keylen":32,"N":16384,"r":8,"p":1}
    char salt_b64[8192];
    salt_b64[0] = 0;
    const char *sp = strstr(c, "\"salt\":\"");
    if (sp) {
        sp += 8;
        long i = 0;
        while (sp[i] && sp[i] != '"' && i < 8190) {
            salt_b64[i] = sp[i]; i++;
        }
        salt_b64[i] = 0;
    }
    long salt_n = 0;
    unsigned char *salt = b64_decode(salt_b64,
        (long)strlen(salt_b64), &salt_n);
    if (!salt) { free(pw); return -1; }
    long keylen = meta_int(c, cn, "keylen", 32);
    long N = meta_int(c, cn, "N", 16384);
    long r = meta_int(c, cn, "r", 8);
    long par = meta_int(c, cn, "p", 1);
    if (keylen <= 0 || keylen > 1048576) {
        free(pw); free(salt); return -1;
    }
    unsigned char *derived = malloc((size_t)keylen);
    if (!derived) { free(pw); free(salt); return -1; }
    uint64_t maxmem = (uint64_t)128 * (uint64_t)r *
        ((uint64_t)N + (uint64_t)par + 2) + (64u << 20);
    int ok = fn((const char *)pw, (size_t)pw_n, salt, (size_t)salt_n,
        (uint64_t)N, (uint64_t)r, (uint64_t)par, maxmem,
        derived, (size_t)keylen);
    free(pw); free(salt);
    if (ok != 1) { free(derived); return -2; }
    long enc_n = 0;
    char *enc = b64_encode(derived, keylen, &enc_n);
    free(derived);
    if (!enc) return -1;
    long need = enc_n + 16;
    if (cap < need) { free(enc); return need; }
    long written = snprintf(out, (size_t)cap,
        "{\"data\":\"%s\"}", enc);
    free(enc);
    return written;
}

static long tok_node_host_call(long op, long a, const char *b, long bn,
                               const char *c, long cn, char *out,
                               long cap) {
    switch (op) {
    case 9010:
        return node_info(out, cap);
    case 9011:
        fflush(stdout);
        fflush(stderr);
        exit((int)a);
    case 9055:
        fflush(stdout);
        fflush(stderr);
        raise(SIGABRT);
        _exit(134);
    case 9054:
        cli_exit_code = a;
        return 0;
    case 9012: {  // write fd
        long n = 0;
        unsigned char *data = b64_decode(b, bn, &n);
        if (!data) return -ENOMEM;
        long done = 0;
        while (done < n) {
            ssize_t w = write((int)a, data + done, (size_t)(n - done));
            if (w < 0) {
                if (errno == EINTR) continue;
                int e = errno;
                free(data);
                return done > 0 ? done : -e;
            }
            done += w;
        }
        free(data);
        return done;
    }
    case 9013: {  // stdin nonblocking chunk read (capped small
                  // so the wantStr retry never re-reads)
        static int nonblock_set = 0;
        if (!nonblock_set) {
            int flags = fcntl(0, F_GETFL, 0);
            if (flags >= 0) fcntl(0, F_SETFL, flags | O_NONBLOCK);
            nonblock_set = 1;
        }
        long want = a > 0 && a < 4096 ? a : 4096;
        unsigned char buf[4096];
        ssize_t r = read(0, buf, (size_t)want);
        if (r > 0) {
            hbuf hb = {0};
            hbuf_lit(&hb, "{\"data\":");
            hbuf_b64_json(&hb, buf, r);
            hbuf_lit(&hb, "}");
            return json_out(&hb, out, cap);
        }
        if (r == 0) return host_copy_n("{\"eof\":1}", 9, out, cap);
        if (errno == EAGAIN || errno == EWOULDBLOCK)
            return host_copy_n("{\"again\":1}", 11, out, cap);
        return json_error(errno, out, cap);
    }
    case 9014: {
        struct timespec ts;
        clock_gettime(CLOCK_MONOTONIC, &ts);
        return (long)ts.tv_sec * 1000000000L + ts.tv_nsec;
    }
    case 9015: {
        struct rusage ru;
        getrusage(RUSAGE_SELF, &ru);
        long rss = ru.ru_maxrss * 1024;
        hbuf hb = {0};
        char num[256];
        snprintf(num, sizeof num,
                 "{\"rss\":%ld,\"heapTotal\":%ld,\"heapUsed\":%ld,"
                 "\"user\":%lld,\"system\":%lld}",
                 rss, rss, rss,
                 (long long)ru.ru_utime.tv_sec * 1000000 +
                     ru.ru_utime.tv_usec,
                 (long long)ru.ru_stime.tv_sec * 1000000 +
                     ru.ru_stime.tv_usec);
        hbuf_lit(&hb, num);
        return json_out(&hb, out, cap);
    }
    case 9016: {
        char *path = path_arg(b, bn);
        if (!path) return -ENOMEM;
        int r = chdir(path);
        int e = errno;
        free(path);
        return r == 0 ? 0 : -e;
    }
    case 9017: {
        char *name = path_arg(b, bn);
        char *value = path_arg(c, cn);
        if (!name || !value) { free(name); free(value); return -ENOMEM; }
        int r = a ? setenv(name, value, 1) : unsetenv(name);
        int e = errno;
        free(name);
        free(value);
        return r == 0 ? 0 : -e;
    }
    case 9018: {
        long sig = 15;
        if (cn > 0) {
            char tmp[32];
            long n = cn < 31 ? cn : 31;
            memcpy(tmp, c, (size_t)n);
            tmp[n] = 0;
            sig = atol(tmp);
        }
        int r = kill((pid_t)a, (int)sig);
        return r == 0 ? 0 : -errno;
    }
    case 9019: {
        if (a < 0) {
            mode_t cur = umask(0);
            umask(cur);
            return (long)cur;
        }
        return (long)umask((mode_t)a);
    }
    case 9020:
    case 9042: {
        struct stat st;
        int r;
        if (op == 9042) {
            r = fstat((int)a, &st);
        } else {
            char *path = path_arg(b, bn);
            if (!path) return json_error(ENOMEM, out, cap);
            r = a ? stat(path, &st) : lstat(path, &st);
            free(path);
        }
        if (r != 0) return json_error(errno, out, cap);
        hbuf hb = {0};
        stat_json(&hb, &st);
        return json_out(&hb, out, cap);
    }
    case 9021: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        FILE *f = fopen(path, "rb");
        free(path);
        if (!f) return json_error(errno, out, cap);
        hbuf data = {0};
        unsigned char chunk[65536];
        size_t r;
        int bad = 0;
        while ((r = fread(chunk, 1, sizeof chunk, f)) > 0) {
            if (!hbuf_put(&data, chunk, (long)r)) { bad = ENOMEM; break; }
            if (data.n > 64L * 1024 * 1024) { bad = EFBIG; break; }
        }
        if (ferror(f) && !bad) bad = errno ? errno : EIO;
        fclose(f);
        if (bad) { free(data.p); return json_error(bad, out, cap); }
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"data\":");
        hbuf_b64_json(&hb, data.p ? data.p : "", data.n);
        hbuf_lit(&hb, "}");
        free(data.p);
        return json_out(&hb, out, cap);
    }
    case 9022: {
        char *path = path_arg(b, bn);
        long dn = 0;
        unsigned char *data = b64_decode(c, cn, &dn);
        if (!path || !data) {
            free(path); free(data);
            return json_error(ENOMEM, out, cap);
        }
        long flags_code = a & 15;
        mode_t mode = (mode_t)((a >> 4) & 07777);
        int flags;
        switch (flags_code) {
        case 1: flags = O_WRONLY | O_CREAT | O_APPEND; break;
        case 2: flags = O_WRONLY | O_CREAT | O_EXCL | O_TRUNC; break;
        case 3: flags = O_WRONLY | O_CREAT | O_EXCL | O_APPEND; break;
        case 4: flags = O_RDWR; break;
        default: flags = O_WRONLY | O_CREAT | O_TRUNC; break;
        }
        int fd = open(path, flags, mode ? mode : 0666);
        free(path);
        if (fd < 0) { int e = errno; free(data); return json_error(e, out, cap); }
        long done = 0;
        int bad = 0;
        while (done < dn) {
            ssize_t w = write(fd, data + done, (size_t)(dn - done));
            if (w < 0) {
                if (errno == EINTR) continue;
                bad = errno;
                break;
            }
            done += w;
        }
        close(fd);
        free(data);
        if (bad) return json_error(bad, out, cap);
        hbuf hb = {0};
        char num[64];
        snprintf(num, sizeof num, "{\"bytes\":%ld}", done);
        hbuf_lit(&hb, num);
        return json_out(&hb, out, cap);
    }
    case 9023: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        DIR *d = opendir(path);
        int e = errno;
        free(path);
        if (!d) return json_error(e, out, cap);
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"entries\":[");
        struct dirent *ent;
        int first = 1;
        while ((ent = readdir(d)) != NULL) {
            if (strcmp(ent->d_name, ".") == 0 ||
                strcmp(ent->d_name, "..") == 0)
                continue;
            int kind = ent->d_type == DT_REG ? 1 :
                       ent->d_type == DT_DIR ? 2 :
                       ent->d_type == DT_LNK ? 3 :
                       ent->d_type == DT_FIFO ? 4 :
                       ent->d_type == DT_SOCK ? 5 :
                       ent->d_type == DT_BLK ? 6 :
                       ent->d_type == DT_CHR ? 7 : 0;
            if (!first) hbuf_lit(&hb, ",");
            first = 0;
            hbuf_lit(&hb, "[");
            hbuf_b64_json(&hb, ent->d_name, (long)strlen(ent->d_name));
            char num[16];
            snprintf(num, sizeof num, ",%d]", kind);
            hbuf_lit(&hb, num);
        }
        closedir(d);
        hbuf_lit(&hb, "]}");
        return json_out(&hb, out, cap);
    }
    case 9024: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        int r = mkdir(path, a ? (mode_t)a : 0777);
        int e = errno;
        free(path);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9025:
    case 9026: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        int r = op == 9025 ? rmdir(path) : unlink(path);
        int e = errno;
        free(path);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9027:
    case 9028:
    case 9033:
    case 9034: {
        char *p1 = path_arg(b, bn);
        char *p2 = path_arg(c, cn);
        if (!p1 || !p2) {
            free(p1); free(p2);
            return json_error(ENOMEM, out, cap);
        }
        int r;
        if (op == 9027) r = rename(p1, p2);
        else if (op == 9033) r = symlink(p1, p2);
        else if (op == 9034) r = link(p1, p2);
        else {
            // copyfile: stream copy, excl flag in a
            int in = open(p1, O_RDONLY);
            if (in < 0) {
                int e = errno;
                free(p1); free(p2);
                return json_error(e, out, cap);
            }
            struct stat st;
            mode_t mode = fstat(in, &st) == 0 ? st.st_mode & 07777 : 0666;
            int flags = O_WRONLY | O_CREAT | O_TRUNC |
                        (a ? O_EXCL : 0);
            int outfd = open(p2, flags, mode);
            if (outfd < 0) {
                int e = errno;
                close(in); free(p1); free(p2);
                return json_error(e, out, cap);
            }
            char buf[65536];
            ssize_t rd;
            r = 0;
            while ((rd = read(in, buf, sizeof buf)) > 0) {
                ssize_t off = 0;
                while (off < rd) {
                    ssize_t w = write(outfd, buf + off,
                                      (size_t)(rd - off));
                    if (w < 0) { r = -1; break; }
                    off += w;
                }
                if (r != 0) break;
            }
            if (rd < 0) r = -1;
            close(in);
            close(outfd);
        }
        int e = errno;
        free(p1);
        free(p2);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9029: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        int r = truncate(path, (off_t)a);
        int e = errno;
        free(path);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9030: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        int r = chmod(path, (mode_t)a);
        int e = errno;
        free(path);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9031: {
        char *path = path_arg(b, bn);
        if (!path) return -ENOMEM;
        int r = access(path, (int)a);
        int e = errno;
        free(path);
        return r == 0 ? 0 : -e;
    }
    case 9032:
    case 9035: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        char resolved[4096];
        const char *result = NULL;
        if (op == 9032) {
            if (realpath(path, resolved)) result = resolved;
        } else {
            ssize_t n = readlink(path, resolved, sizeof resolved - 1);
            if (n >= 0) {
                resolved[n] = 0;
                result = resolved;
            }
        }
        int e = errno;
        free(path);
        if (!result) return json_error(e, out, cap);
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"path\":");
        hbuf_b64_json(&hb, result, (long)strlen(result));
        hbuf_lit(&hb, "}");
        return json_out(&hb, out, cap);
    }
    case 9036: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        char tmp[128];
        long n = cn < 127 ? cn : 127;
        memcpy(tmp, c, (size_t)n);
        tmp[n] = 0;
        double atime = 0, mtime = 0;
        sscanf(tmp, "[%lf,%lf]", &atime, &mtime);
        struct timespec ts[2];
        ts[0].tv_sec = (time_t)(atime / 1000);
        ts[0].tv_nsec = (long)((atime - ts[0].tv_sec * 1000.0) * 1e6);
        ts[1].tv_sec = (time_t)(mtime / 1000);
        ts[1].tv_nsec = (long)((mtime - ts[1].tv_sec * 1000.0) * 1e6);
        int r = utimensat(AT_FDCWD, path, ts, 0);
        int e = errno;
        free(path);
        return r == 0 ? json_ok(out, cap) : json_error(e, out, cap);
    }
    case 9037: {
        char *prefix = path_arg(b, bn);
        if (!prefix) return json_error(ENOMEM, out, cap);
        long plen = (long)strlen(prefix);
        char *tmpl = malloc((size_t)plen + 7);
        if (!tmpl) { free(prefix); return json_error(ENOMEM, out, cap); }
        memcpy(tmpl, prefix, (size_t)plen);
        memcpy(tmpl + plen, "XXXXXX", 7);
        free(prefix);
        char *made = mkdtemp(tmpl);
        int e = errno;
        if (!made) { free(tmpl); return json_error(e, out, cap); }
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"path\":");
        hbuf_b64_json(&hb, made, (long)strlen(made));
        hbuf_lit(&hb, "}");
        free(tmpl);
        return json_out(&hb, out, cap);
    }
    case 9038: {
        char *path = path_arg(b, bn);
        if (!path) return json_error(ENOMEM, out, cap);
        char fl[16];
        long n = cn < 15 ? cn : 15;
        memcpy(fl, c, (size_t)n);
        fl[n] = 0;
        int flags = -1;
        if (strcmp(fl, "r") == 0) flags = O_RDONLY;
        else if (strcmp(fl, "r+") == 0) flags = O_RDWR;
        else if (strcmp(fl, "w") == 0) flags = O_WRONLY | O_CREAT | O_TRUNC;
        else if (strcmp(fl, "w+") == 0) flags = O_RDWR | O_CREAT | O_TRUNC;
        else if (strcmp(fl, "wx") == 0) flags = O_WRONLY | O_CREAT | O_EXCL;
        else if (strcmp(fl, "a") == 0) flags = O_WRONLY | O_CREAT | O_APPEND;
        else if (strcmp(fl, "a+") == 0) flags = O_RDWR | O_CREAT | O_APPEND;
        else if (strcmp(fl, "ax") == 0) flags = O_WRONLY | O_CREAT | O_EXCL | O_APPEND;
        if (flags < 0) { free(path); return json_error(EINVAL, out, cap); }
        int fd = open(path, flags, a ? (mode_t)a : 0666);
        int e = errno;
        free(path);
        if (fd < 0) return json_error(e, out, cap);
        hbuf hb = {0};
        char num[64];
        snprintf(num, sizeof num, "{\"fd\":%d}", fd);
        hbuf_lit(&hb, num);
        return json_out(&hb, out, cap);
    }
    case 9039: {
        char tmp[128];
        long n = cn < 127 ? cn : 127;
        memcpy(tmp, c, (size_t)n);
        tmp[n] = 0;
        long length = 0;
        long long position = -1;
        sscanf(tmp, "[%ld,%lld]", &length, &position);
        if (length < 0) length = 0;
        if (length > 16L * 1024 * 1024) length = 16L * 1024 * 1024;
        unsigned char *buf = malloc((size_t)(length > 0 ? length : 1));
        if (!buf) return json_error(ENOMEM, out, cap);
        ssize_t r = position >= 0
            ? pread((int)a, buf, (size_t)length, (off_t)position)
            : read((int)a, buf, (size_t)length);
        int e = errno;
        if (r < 0) { free(buf); return json_error(e, out, cap); }
        hbuf hb = {0};
        char num[64];
        hbuf_lit(&hb, "{\"data\":");
        hbuf_b64_json(&hb, buf, r);
        snprintf(num, sizeof num, ",\"bytesRead\":%ld}", (long)r);
        hbuf_lit(&hb, num);
        free(buf);
        return json_out(&hb, out, cap);
    }
    case 9040: {
        long dn = 0;
        unsigned char *data = b64_decode(b, bn, &dn);
        if (!data) return json_error(ENOMEM, out, cap);
        char tmp[64];
        long n = cn < 63 ? cn : 63;
        memcpy(tmp, c, (size_t)n);
        tmp[n] = 0;
        long long position = cn > 0 ? atoll(tmp) : -1;
        ssize_t w = position >= 0
            ? pwrite((int)a, data, (size_t)dn, (off_t)position)
            : write((int)a, data, (size_t)dn);
        int e = errno;
        free(data);
        if (w < 0) return json_error(e, out, cap);
        hbuf hb = {0};
        char num[64];
        snprintf(num, sizeof num, "{\"bytes\":%ld}", (long)w);
        hbuf_lit(&hb, num);
        return json_out(&hb, out, cap);
    }
    case 9041: {
        int r = close((int)a);
        return r == 0 ? json_ok(out, cap)
                      : json_error(errno, out, cap);
    }
    case 9043: {
        int fd = (int)(a / 2);
        int r = (a % 2) ? fdatasync(fd) : fsync(fd);
        return r == 0 ? json_ok(out, cap)
                      : json_error(errno, out, cap);
    }
    case 9044: {
        char tmp[64];
        long n = cn < 63 ? cn : 63;
        memcpy(tmp, c, (size_t)n);
        tmp[n] = 0;
        int r = ftruncate((int)a, (off_t)atoll(tmp));
        return r == 0 ? json_ok(out, cap)
                      : json_error(errno, out, cap);
    }
    case 9045: {
        char tmp[64];
        long n = cn < 63 ? cn : 63;
        memcpy(tmp, c, (size_t)n);
        tmp[n] = 0;
        int r = fchmod((int)a, (mode_t)atol(tmp));
        return r == 0 ? json_ok(out, cap)
                      : json_error(errno, out, cap);
    }
    case 9050: {
        char *host_name = path_arg(b, bn);
        if (!host_name) return json_error(ENOMEM, out, cap);
        struct addrinfo hints;
        memset(&hints, 0, sizeof hints);
        hints.ai_family = a == 4 ? AF_INET : a == 6 ? AF_INET6 : AF_UNSPEC;
        hints.ai_socktype = SOCK_STREAM;
        struct addrinfo *res = NULL;
        int gai = getaddrinfo(host_name, NULL, &hints, &res);
        free(host_name);
        if (gai != 0) return json_error(EINVAL, out, cap);
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"addresses\":[");
        int first = 1;
        for (struct addrinfo *ai = res; ai; ai = ai->ai_next) {
            char ip[128] = "";
            int fam = 0;
            if (ai->ai_family == AF_INET) {
                struct sockaddr_in *sin = (void *)ai->ai_addr;
                inet_ntop(AF_INET, &sin->sin_addr, ip, sizeof ip);
                fam = 4;
            } else if (ai->ai_family == AF_INET6) {
                struct sockaddr_in6 *sin6 = (void *)ai->ai_addr;
                inet_ntop(AF_INET6, &sin6->sin6_addr, ip, sizeof ip);
                fam = 6;
            } else {
                continue;
            }
            // dedupe identical address strings
            int dup = 0;
            if (hb.p && strstr(hb.p, ip)) dup = 1;
            if (dup) continue;
            if (!first) hbuf_lit(&hb, ",");
            first = 0;
            hbuf_lit(&hb, "[");
            hbuf_json_str(&hb, ip, (long)strlen(ip));
            char num[16];
            snprintf(num, sizeof num, ",%d]", fam);
            hbuf_lit(&hb, num);
        }
        freeaddrinfo(res);
        hbuf_lit(&hb, "]}");
        return json_out(&hb, out, cap);
    }
    case 9051: {
        struct ifaddrs *ifs = NULL;
        if (getifaddrs(&ifs) != 0)
            return json_error(errno, out, cap);
        hbuf hb = {0};
        hbuf_lit(&hb, "{\"ifaces\":{");
        int first_name = 1;
        for (struct ifaddrs *ifa = ifs; ifa; ifa = ifa->ifa_next) {
            if (!ifa->ifa_addr) continue;
            int fam = ifa->ifa_addr->sa_family == AF_INET ? 4 :
                      ifa->ifa_addr->sa_family == AF_INET6 ? 6 : 0;
            if (!fam) continue;
            // group by name: emit each interface once with all
            // its addresses by scanning from the head each time
            int seen_before = 0;
            for (struct ifaddrs *p = ifs; p != ifa; p = p->ifa_next) {
                if (p->ifa_addr &&
                    (p->ifa_addr->sa_family == AF_INET ||
                     p->ifa_addr->sa_family == AF_INET6) &&
                    strcmp(p->ifa_name, ifa->ifa_name) == 0)
                    seen_before = 1;
            }
            if (seen_before) continue;
            if (!first_name) hbuf_lit(&hb, ",");
            first_name = 0;
            hbuf_json_str(&hb, ifa->ifa_name,
                          (long)strlen(ifa->ifa_name));
            hbuf_lit(&hb, ":[");
            int first_addr = 1;
            for (struct ifaddrs *p = ifs; p; p = p->ifa_next) {
                if (!p->ifa_addr ||
                    strcmp(p->ifa_name, ifa->ifa_name) != 0)
                    continue;
                int pfam = p->ifa_addr->sa_family == AF_INET ? 4 :
                           p->ifa_addr->sa_family == AF_INET6 ? 6 : 0;
                if (!pfam) continue;
                char ip[128] = "", mask[128] = "";
                if (pfam == 4) {
                    struct sockaddr_in *sin = (void *)p->ifa_addr;
                    inet_ntop(AF_INET, &sin->sin_addr, ip, sizeof ip);
                    if (p->ifa_netmask) {
                        struct sockaddr_in *m = (void *)p->ifa_netmask;
                        inet_ntop(AF_INET, &m->sin_addr, mask,
                                  sizeof mask);
                    }
                } else {
                    struct sockaddr_in6 *sin6 = (void *)p->ifa_addr;
                    inet_ntop(AF_INET6, &sin6->sin6_addr, ip,
                              sizeof ip);
                    if (p->ifa_netmask) {
                        struct sockaddr_in6 *m =
                            (void *)p->ifa_netmask;
                        inet_ntop(AF_INET6, &m->sin6_addr, mask,
                                  sizeof mask);
                    }
                }
                if (!first_addr) hbuf_lit(&hb, ",");
                first_addr = 0;
                hbuf_lit(&hb, "[");
                hbuf_json_str(&hb, ip, (long)strlen(ip));
                char num[64];
                snprintf(num, sizeof num, ",%d,", pfam);
                hbuf_lit(&hb, num);
                hbuf_json_str(&hb, mask, (long)strlen(mask));
                snprintf(num, sizeof num, ",%d]",
                         (p->ifa_flags & IFF_LOOPBACK) ? 1 : 0);
                hbuf_lit(&hb, num);
            }
            hbuf_lit(&hb, "]");
        }
        freeifaddrs(ifs);
        hbuf_lit(&hb, "}}");
        return json_out(&hb, out, cap);
    }
    case 9052: {
        if (a > 0 && a < 64) {
            struct sigaction sa;
            memset(&sa, 0, sizeof sa);
            sa.sa_handler = sig_record;
            sigemptyset(&sa.sa_mask);
            sigaction((int)a, &sa, NULL);
        }
        return 0;
    }
    case 9053: {
        for (int i = 1; i < 64; i++) {
            if (sig_pending[i]) {
                sig_pending[i] = 0;
                return i;
            }
        }
        return 0;
    }
    case 9060:
        return spawn_start(b, bn);
    case 9061:
        return spawn_poll(a, out, cap);
    case 9062: {
        if (a < 0 || a >= TOK_SPAWN_SLOTS || !spawn_slots[a].used)
            return -EINVAL;
        long dn = 0;
        unsigned char *data = b64_decode(b, bn, &dn);
        if (!data) return -ENOMEM;
        spawn_slot *slot = &spawn_slots[a];
        if (slot->stdin_fd < 0 && !slot->stdin_closed) {
            free(data);
            return -EPIPE;
        }
        if (!hbuf_put(&slot->stdin_buf, data, dn)) {
            free(data);
            return -ENOMEM;
        }
        free(data);
        spawn_flush_stdin(slot);
        return dn;
    }
    case 9063:
        if (a < 0 || a >= TOK_SPAWN_SLOTS || !spawn_slots[a].used)
            return -EINVAL;
        spawn_slots[a].stdin_closed = 1;
        spawn_flush_stdin(&spawn_slots[a]);
        return 0;
    case 9064: {
        if (a < 0 || a >= TOK_SPAWN_SLOTS || !spawn_slots[a].used)
            return -EINVAL;
        long sig = 15;
        if (bn > 0) {
            char tmp[32];
            long n = bn < 31 ? bn : 31;
            memcpy(tmp, b, (size_t)n);
            tmp[n] = 0;
            sig = atol(tmp);
        }
        int r = kill(spawn_slots[a].pid, (int)sig);
        return r == 0 ? 0 : -errno;
    }
    case 9065: {
        if (a < 0 || a >= TOK_SPAWN_SLOTS || !spawn_slots[a].used)
            return -EINVAL;
        spawn_slot *slot = &spawn_slots[a];
        if (!slot->exited) {
            kill(slot->pid, SIGKILL);
            int status;
            while (waitpid(slot->pid, &status, 0) < 0 &&
                   errno == EINTR) {}
        }
        spawn_slot_clear(slot);
        slot->used = 0;
        return 0;
    }
    case 9070:
        return serve_start(b, bn, out, cap);
    case 9071:
        return serve_poll(a, out, cap);
    case 9072:
        return serve_respond(a, b, bn, c, cn);
    case 9073: {
        if (a < 0 || a >= TOK_SERVE_SLOTS || !serve_slots[a].used)
            return -EINVAL;
        serve_slot *slot = &serve_slots[a];
        close(slot->listen_fd);
        for (int i = 0; i < TOK_SERVE_CONNS; i++)
            if (slot->conns[i].fd >= 0) close(slot->conns[i].fd);
        free(slot->pending);
        memset(slot, 0, sizeof *slot);
        return 0;
    }
    case 9091:
        return tcp_connect(b, bn, out, cap);
    case 9092:
        return tcp_listen(b, bn, out, cap);
    case 9093:
        return tcp_poll(a, out, cap);
    case 9094: {
        if (a < 0 || a >= TOK_TCP_SLOTS || !tcp_slots[a].used ||
            tcp_slots[a].is_listener)
            return -EINVAL;
        long dn = 0;
        unsigned char *data = b64_decode(b, bn, &dn);
        if (!data) return -ENOMEM;
        long done = 0;
        int send_err = 0;
        while (done < dn) {
            ssize_t w = send(tcp_slots[a].fd, data + done,
                             (size_t)(dn - done), MSG_NOSIGNAL);
            if (w > 0) { done += w; continue; }
            if (w < 0 && errno == EINTR) continue;
            if (w < 0 && (errno == EAGAIN || errno == EWOULDBLOCK))
                break;
            send_err = errno ? errno : EIO;
            break;
        }
        free(data);
        if (send_err && done == 0) return -send_err;
        return done;
    }
    case 9095: {
        if (a < 0 || a >= TOK_TCP_SLOTS || !tcp_slots[a].used)
            return -EINVAL;
        tcp_slot *slot = &tcp_slots[a];
        int shutdown_write = bn > 0 && b[0] == '1';
        if (shutdown_write && !slot->is_listener) {
            shutdown(slot->fd, SHUT_WR);
            return 0;
        }
        close(slot->fd);
        free(slot->pending);
        memset(slot, 0, sizeof *slot);
        return 0;
    }
    case 9090: {  // readfile_text: raw bytes, null on error
        char *path = path_arg(b, bn);
        if (!path) return -1;
        FILE *f = fopen(path, "rb");
        free(path);
        if (!f) return -1;
        hbuf data = {0};
        unsigned char chunk[65536];
        size_t r;
        int bad = 0;
        while ((r = fread(chunk, 1, sizeof chunk, f)) > 0) {
            if (!hbuf_put(&data, chunk, (long)r)) { bad = 1; break; }
            if (data.n > 64L * 1024 * 1024) { bad = 1; break; }
        }
        if (ferror(f)) bad = 1;
        fclose(f);
        if (bad) { free(data.p); return -1; }
        long rr = host_copy_n(data.p ? data.p : "", data.n, out, cap);
        free(data.p);
        return rr;
    }
    case 9080:
        return password_hash(b, bn, c, cn, out, cap);
    case 9081:
        return password_verify(b, bn, c, cn);
    case 9096:
        return scrypt_host(b, bn, c, cn, out, cap);
    case 9084: {
        char tmp[64];
        long n = bn < 63 ? bn : 63;
        memcpy(tmp, b, (size_t)n);
        tmp[n] = 0;
        long long offset = atoll(tmp);
        long m = cn < 63 ? cn : 63;
        memcpy(tmp, c, (size_t)m);
        tmp[m] = 0;
        long whence = atol(tmp);
        off_t r = lseek((int)a, (off_t)offset, (int)whence);
        return r < 0 ? -errno : (long)r;
    }
    default:
        return -1;
    }
}

long pluto_host_call(long op, long a, const char *b, long bn,
                     const char *c, long cn, char *out, long cap) {
    if (op < 9000 || op > 9099) return -1;  // Pluto ops: absent
    if (op >= 9010) return tok_node_host_call(op, a, b, bn, c, cn, out, cap);
    switch (op) {
    case 9000: {  // now_us
        struct timespec ts;
        clock_gettime(CLOCK_MONOTONIC, &ts);
        return (long)ts.tv_sec * 1000000L + ts.tv_nsec / 1000;
    }
    case 9001: {  // sleep_ms
        if (a > 0) {
            struct timespec ts;
            ts.tv_sec = a / 1000;
            ts.tv_nsec = (a % 1000) * 1000000L;
            nanosleep(&ts, NULL);
        }
        return 0;
    }
    case 9002: {  // random base64
        if (a < 0 || a > 1048576) return -1;
        unsigned char *buf = malloc((size_t)(a > 0 ? a : 1));
        if (!buf) return -1;
        long got = 0;
        while (got < a) {
            ssize_t r = getrandom(buf + got, (size_t)(a - got), 0);
            if (r <= 0) { free(buf); return -1; }
            got += r;
        }
        long bn2 = 0;
        char *b64 = b64_encode(buf, a, &bn2);
        free(buf);
        if (!b64) return -1;
        long r = host_copy_n(b64, bn2, out, cap);
        free(b64);
        return r;
    }
    case 9003:
        return fetch_start(a, b, bn, c, cn);
    case 9004: {  // fetch_poll: null while pending; slot freed
                  // only once the result fully copied out (the
                  // engine retries with a bigger buffer)
        if (a < 0 || a >= TOK_FETCH_SLOTS) return -1;
        pthread_mutex_lock(&fetch_mu);
        fetch_slot *slot = &fetch_slots[a];
        if (!slot->used || !slot->done) {
            pthread_mutex_unlock(&fetch_mu);
            return -1;
        }
        long r = host_copy_n(slot->result, slot->result_n, out, cap);
        if (cap >= slot->result_n) fetch_slot_free(slot);
        pthread_mutex_unlock(&fetch_mu);
        return r;
    }
    case 9005: {
        if (a < 0 || a >= TOK_FETCH_SLOTS) return -1;
        pthread_mutex_lock(&fetch_mu);
        if (fetch_slots[a].used) fetch_slots[a].aborted = 1;
        pthread_mutex_unlock(&fetch_mu);
        return 1;
    }
    case 9006:
        return host_compress(a, 0, b, bn, out, cap);
    case 9007:
        return host_compress(a, 1, b, bn, out, cap);
    case 9008: {  // info
        char json[128];
        long cpus = sysconf(_SC_NPROCESSORS_ONLN);
        if (cpus < 1) cpus = 1;
        int n = snprintf(json, sizeof json,
                         "{\"cpus\":%ld,\"platform\":\"linux\","
                         "\"arch\":\"x86_64\"}", cpus);
        return host_copy_n(json, n, out, cap);
    }
    default:
        return -1;
    }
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

// ---- tok-wasm host trampolines (wasm_jit.tok) ----
// Native wasm entry: status = fn(ctx, args, results).
// Host events from native code call tok_wasm_host, which
// forwards to the exported Tok dispatch (imports, grow,
// deadline, table ops). W^X discipline as the JS JIT:
// code mappings are tok_jit_alloc/seal; linear memories
// and registry data are plain RW mmap, never executable.
#include <stdint.h>
long tok_wasm_dispatch(long ctx, long event, long index,
                       long args, long results);
typedef long (*tok_wasm_fn)(long *ctx, long *args,
                            long *results);
long tok_wasm_call(long fn, long ctx, long args,
                   long results) {
    tok_wasm_fn f = (tok_wasm_fn)(uintptr_t)fn;
    return f((long *)(uintptr_t)ctx,
             (long *)(uintptr_t)args,
             (long *)(uintptr_t)results);
}
static long tok_wasm_host(long *ctx, long event, long index,
                          long *args, long *results) {
    return tok_wasm_dispatch((long)(uintptr_t)ctx, event,
                             index, (long)(uintptr_t)args,
                             (long)(uintptr_t)results);
}
long tok_wasm_host_addr(void) {
    return (long)(uintptr_t)(void *)tok_wasm_host;
}
void *tok_wasm_mem_alloc(long bytes) {
    if (bytes <= 0) bytes = 4096;
    long n = (bytes + 4095) / 4096 * 4096;
    void *p = mmap(NULL, (size_t)n, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    return p == MAP_FAILED ? NULL : p;
}
long tok_wasm_mem_free(long p, long bytes) {
    if (!p) return 0;
    long n = (bytes + 4095) / 4096 * 4096;
    if (n <= 0) n = 4096;
    return munmap((void *)(uintptr_t)p, (size_t)n);
}
// Host log (deopt lines): stderr in the CLI, never stdout,
// so differential stdout stays identical to Node/Bun.
void tok_wasm_log(const char *msg, long len) {
    if (len > 0) fwrite(msg, 1, (size_t)len, stderr);
    fputc('\n', stderr);
    fflush(stderr);
}
// Linear-memory sync against the JS byte array (packed
// doubles, one byte value each): native loop, both ways.
long tok_wasm_sync_in(long dst, double *src, long n) {
    unsigned char *d = (unsigned char *)(uintptr_t)dst;
    for (long i = 0; i < n; i++)
        d[i] = (unsigned char)src[i];
    return 0;
}
long tok_wasm_sync_out(double *dst, long src, long n) {
    const unsigned char *s =
        (const unsigned char *)(uintptr_t)src;
    for (long i = 0; i < n; i++) dst[i] = (double)s[i];
    return 0;
}
long tok_wasm_entries_fill(long dst, long n, long v) {
    long *d = (long *)(uintptr_t)dst;
    for (long i = 0; i < n; i++) d[i] = v;
    return 0;
}
// Native byte-buffer fill (__tokBytes op 6, wasm_jit.tok).
long tok_wasm_fill_bytes(long dst, long n, long v) {
    if (!dst || n <= 0) return 0;
    memset((void *)(uintptr_t)dst, (int)(v & 0xff),
           (size_t)n);
    return 0;
}
