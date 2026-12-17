#!/usr/bin/env python3
"""Regenerate the jsReset scalar assignments in js.tok.

jsReset rewinds the engine to its pre-jsInit state (fresh realm
in the same process: navigation reset for Pluto). Every mutable
top-level scalar must return to its declared initial value, or
state leaks across realms (globals, module dedup, prototype
pollution). Hand-maintaining 675 assignments would drift, so
they are generated from the declarations themselves: run this
after adding a top-level global. `--check` verifies the section
in js.tok matches the declarations (CI / pre-push).

Preserved across reset (host config / process state, not realm
state): jsDeadlineMsCfg, jsMemLimit (host budgets), rngState
(Math.random must not replay the same sequence per document),
dumpCode (CLI flag).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS = ROOT / "js.tok"
PRESERVE = {"jsDeadlineMsCfg", "jsMemLimit", "rngState", "dumpCode"}
BEGIN = "// BEGIN GENERATED jsReset scalars (scripts/gen_js_reset.py)"
END = "// END GENERATED jsReset scalars"


def scalars(src: str):
    out = []
    for line in src.splitlines():
        m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*) := (.+)$", line)
        if not m:
            continue
        name, val = m.group(1), m.group(2).split(" //")[0].strip()
        if val.startswith("alloc("):
            continue
        if re.match(r"^(CAP_|T_|ATTR_|EK_)", name):
            continue
        if name in PRESERVE:
            continue
        if not re.fullmatch(r"-?\d+(\.\d+)?", val):
            raise SystemExit(f"non-literal top-level scalar {name} := {val}; "
                             "teach gen_js_reset.py about it")
        out.append((name, val))
    return out


def render(src: str) -> str:
    items = scalars(src)
    chunks = [items[i:i + 170] for i in range(0, len(items), 170)]
    lines = [BEGIN]
    for idx, chunk in enumerate(chunks, 1):
        lines.append(f"fn jsResetScalars{idx}() {{")
        for name, val in chunk:
            lines.append(f"  {name} = {val}")
        lines.append("}")
    lines.append("fn jsResetAllScalars() {")
    for idx in range(1, len(chunks) + 1):
        lines.append(f"  jsResetScalars{idx}()")
    lines.append("}")
    lines.append(END)
    return "\n".join(lines)


def main() -> int:
    src = JS.read_text()
    section = render(src)
    if BEGIN not in src or END not in src:
        raise SystemExit("generated-section markers missing in js.tok")
    head, rest = src.split(BEGIN, 1)
    _, tail = rest.split(END, 1)
    new = head + section + tail
    if "--check" in sys.argv:
        if new != src:
            print("jsReset scalars stale: run scripts/gen_js_reset.py")
            return 1
        print(f"jsReset scalars current ({len(scalars(src))} assignments)")
        return 0
    JS.write_text(new)
    print(f"wrote {len(scalars(src))} jsReset assignments")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
