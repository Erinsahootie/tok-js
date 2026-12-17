#!/bin/sh
set -e
cd "$(dirname "$0")"
python3 ../tok-lang/tokc.py cli.tok --target x86_64 --arena-mib 256 -o tok-js
clang tok-js.s jit_shim.c -lm -o tok-js.elf
echo "built tok-js.elf"
