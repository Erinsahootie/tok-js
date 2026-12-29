import subprocess, glob, sys, os
os.chdir(os.path.dirname(os.path.abspath(__file__)) + "/..")
fails = 0
for f in sorted(glob.glob("tests/*.js")) + sorted(glob.glob("tests/modules/*/main.mjs")):
    # --js-explicit-resource-management: Node 24 still gates
    # `using` / `await using` declarations (tests 212+) behind
    # this V8 flag; tok-js implements them unconditionally.
    node = subprocess.run(
        ["node", "--js-explicit-resource-management", f],
        capture_output=True, text=True, timeout=30)
    tok = subprocess.run(["./tok-js.elf", f], capture_output=True, text=True, timeout=30)
    if node.stdout == tok.stdout and node.returncode == tok.returncode:
        print(f"PASS {f}")
    else:
        fails += 1
        print(f"FAIL {f} (node rc={node.returncode} tok rc={tok.returncode})")
        nl, tl = node.stdout.splitlines(), tok.stdout.splitlines()
        for i in range(max(len(nl), len(tl))):
            a = nl[i] if i < len(nl) else "<missing>"
            b = tl[i] if i < len(tl) else "<missing>"
            if a != b: print(f"  line {i+1}: node={a!r} tok={b!r}")
        if tok.stderr: print("  tok stderr:", tok.stderr[:500])
print(f"{'ALL PASS' if fails==0 else str(fails)+' FAILURES'}")
sys.exit(1 if fails else 0)
