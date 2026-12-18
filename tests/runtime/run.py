#!/usr/bin/env python3
"""RT1 differential harness: tests/runtime/*.js|mjs run under
tok-js, Node and Bun with identical stdout + exit code.
RT5: bun_* scripts compare tok-js vs Bun only, deno_* scripts
compare tok-js vs Deno (deno run -A) when a Deno binary is
found (PATH or ~/.deno/bin/deno), else tok-js vs the sibling
.expected file (spec-shaped assertions, labelled in output).
tests/runtime/tok-only/*.js compare against .expected stdout
(features Node/Bun shape differently: WinterTC rejection
events, self/reportError, console.table, honest stubs).

A localhost HTTP server (ephemeral port) backs fetch tests;
its origin is written to _origin.mjs for the .mjs tests and
removed afterwards. stderr is shown on failure, not compared
(engine error text differs by design).
"""
import glob
import gzip
import http.server
import os
import shutil
import subprocess
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
os.chdir(ROOT)


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def _send(self, code, body, ctype="text/plain", extra=None):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or []):
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _handle(self):
        path = self.path.split("?")[0]
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        if path == "/hello":
            self._send(200, "hello from server")
        elif path == "/json":
            self._send(200, '{"answer":42,"items":[1,2,3]}',
                       "application/json")
        elif path == "/echo":
            self._send(200, "%s|%s|%s" % (
                self.command, body.decode("utf-8", "replace"),
                self.headers.get("x-test", "-")))
        elif path == "/redirect":
            self._send(302, "", extra=[("Location", "/hello")])
        elif path == "/status/404":
            self._send(404, "not here")
        elif path == "/headers":
            self._send(200, "hdr", extra=[
                ("x-custom", "yes"),
                ("Set-Cookie", "a=1; Path=/"),
                ("Set-Cookie", "b=2; Path=/"),
            ])
        elif path == "/slow":
            time.sleep(0.05)
            self._send(200, "slow done")
        elif path == "/gzip":
            payload = gzip.compress(b"gzipped hello")
            self._send(200, payload, extra=[
                ("Content-Encoding", "gzip")])
        else:
            self._send(404, "unknown")

    do_GET = _handle
    do_POST = _handle
    do_PUT = _handle
    do_DELETE = _handle
    do_HEAD = _handle


def run(cmd, timeout=20, input_text=None, env_extra=None):
    env = dict(os.environ)
    if env_extra:
        env.update(env_extra)
    try:
        p = subprocess.run(cmd, capture_output=True, text=True,
                           timeout=timeout, input=input_text,
                           stdin=None if input_text is not None
                           else subprocess.DEVNULL, env=env)
        return p.returncode, p.stdout, p.stderr
    except subprocess.TimeoutExpired as e:
        return -99, (e.stdout or b"").decode() if isinstance(
            e.stdout, bytes) else (e.stdout or ""), "TIMEOUT"


def main():
    class Server(http.server.ThreadingHTTPServer):
        daemon_threads = True
        def handle_error(self, request, client_address):
            pass  # aborted fetches reset connections; not a failure
    server = Server(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    origin_path = os.path.join(ROOT, "tests/runtime/_origin.mjs")
    with open(origin_path, "w") as f:
        f.write('export const ORIGIN = "http://127.0.0.1:%d";\n' % port)
    fails = 0
    total = 0
    try:
        deno_bin = shutil.which("deno") or os.path.expanduser(
            "~/.deno/bin/deno")
        if not os.path.exists(deno_bin):
            deno_bin = None
        files = sorted(glob.glob("tests/runtime/*.js") +
                       glob.glob("tests/runtime/*.mjs"))
        for f in files:
            base_name = os.path.basename(f)
            if base_name.startswith("_"):
                continue
            total += 1
            results = {}
            # RT4 node_* / RT5 bun_*+deno_* tests get
            # deterministic argv/env/stdin
            is_node = base_name.startswith("node_")
            is_bun = base_name.startswith("bun_")
            is_deno = base_name.startswith("deno_")
            shaped = is_node or is_bun or is_deno
            extra = ["alpha", "beta"] if shaped else []
            if is_bun:
                runners = [("tok", ["./tok-js.elf", f] + extra),
                           ("bun", ["bun", f] + extra)]
            elif is_deno and deno_bin:
                runners = [("tok", ["./tok-js.elf", f] + extra),
                           ("deno", [deno_bin, "run", "-A", f] + extra)]
            elif is_deno:
                runners = [("tok", ["./tok-js.elf", f] + extra)]
            else:
                runners = [("tok", ["./tok-js.elf", f] + extra),
                           ("node", ["node", f] + extra),
                           ("bun", ["bun", f] + extra)]
            for name, cmd in runners:
                results[name] = run(
                    cmd,
                    input_text="stdin-line\nsecond\n" if shaped else None,
                    env_extra={"TOK_RT_TEST": "hello-rt4"} if shaped else None)
            if is_deno and not deno_bin:
                # No Deno oracle: spec-shaped expected output.
                expected_path = os.path.splitext(f)[0] + ".expected"
                with open(expected_path) as fh:
                    expected = fh.read()
                rc_file = os.path.splitext(f)[0] + ".rc"
                expected_rc = 0
                if os.path.exists(rc_file):
                    with open(rc_file) as fh:
                        expected_rc = int(fh.read().strip())
                rc, out, err = results["tok"]
                if rc == expected_rc and out == expected:
                    print("PASS %s (tok-only, no Deno oracle)" % f)
                else:
                    fails += 1
                    print("FAIL %s (tok-only, no Deno oracle) "
                          "rc=%d expected_rc=%d"
                          % (f, rc, expected_rc))
                    print("  stdout=%r" % out)
                    print("  expected=%r" % expected)
                    if err.strip():
                        print("  stderr=%r" % err[:400])
                continue
            base = results[runners[-1][0]]
            ok = all(results[n][0] == base[0] and
                     results[n][1] == base[1] for n in results)
            if ok:
                print("PASS %s" % f)
            else:
                fails += 1
                print("FAIL %s" % f)
                for name, _cmd in runners:
                    rc, out, err = results[name]
                    print("  %s rc=%d stdout=%r" % (name, rc, out))
                    if err.strip():
                        print("  %s stderr=%r" % (name, err[:400]))
        for f in sorted(glob.glob("tests/runtime/tok-only/*.js")):
            total += 1
            with open(f[:-3] + ".expected") as fh:
                expected = fh.read()
            rc_file = f[:-3] + ".rc"
            expected_rc = 0
            if os.path.exists(rc_file):
                with open(rc_file) as fh:
                    expected_rc = int(fh.read().strip())
            rc, out, err = run(["./tok-js.elf", f])
            if rc == expected_rc and out == expected:
                print("PASS %s (tok-only)" % f)
            else:
                fails += 1
                print("FAIL %s (tok-only) rc=%d expected_rc=%d" %
                      (f, rc, expected_rc))
                print("  stdout=%r" % out)
                print("  expected=%r" % expected)
                if err.strip():
                    print("  stderr=%r" % err[:400])
    finally:
        server.shutdown()
        if os.path.exists(origin_path):
            os.remove(origin_path)
    print("%d/%d PASS" % (total - fails, total) if fails
          else "ALL PASS (%d)" % total)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
