#!/bin/sh
set -e
cd "$(dirname "$0")"
python3 scripts/gen_runtime_prelude.py
python3 ../tok-lang/tokc.py cli.tok --target x86_64 --arena-mib 448 -o tok-js
# libcurl for fetch: prefer -lcurl (dev package), fall back to the
# versioned runtime library when only that is installed.
CURL_LIB="-lcurl"
if ! echo 'int main(void){return 0;}' | clang -x c - -lcurl -o /dev/null 2>/dev/null; then
  FOUND=$(ldconfig -p 2>/dev/null | awk '/libcurl\.so\.4 /{print $NF; exit}')
  if [ -n "$FOUND" ]; then CURL_LIB="$FOUND"; fi
fi
clang tok-js.s jit_shim.c -lm "$CURL_LIB" -lz -lpthread -ldl -o tok-js.elf
echo "built tok-js.elf"
