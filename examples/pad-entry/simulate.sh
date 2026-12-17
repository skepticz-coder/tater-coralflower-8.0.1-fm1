#!/bin/sh
set -eu
# Run from the root of the matching TATER CoralFlower C4 checkout.
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
test -f port/c4/test_ui.c
python3 -B "$here/check.py"
python3 -B firmware/tools/build.py --gen-only
mkdir -p build/parity
cc -O1 -w -std=gnu11 -Ifirmware/tools/emu/web/compat -Ifirmware/build/gen -Ifirmware/firmware/src -DEMU_WEB -o build/parity/test_ui port/c4/test_ui.c
python3 -B port/c4/pack_course.py --walk build/parity/test_ui build/pad-entry.tcf4 "$here/01-pad.md"
