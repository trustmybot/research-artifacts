#!/bin/bash
# Usage: build_trees.sh <workdir>; builds <workdir>/trees/<sheet>-{base,gold,candidate}
# Patches are taken from <workdir>/patches/<sheet>/ (made by extract_patches.py).
set -e
W="$1"
C=<scratch>/audit/cache/django
build() {
  local sheet=$1 sha=$2 kind=$3
  local dest="$W/trees/$sheet-$kind"
  if [ -d "$dest" ]; then echo "exists $dest"; return; fi
  mkdir -p "$dest"
  tar -xzf "$C/django-$sha.tar.gz" -C "$dest" --strip-components=1
  if [ "$kind" != base ]; then
    (cd "$dest" && git apply --verbose "$W/patches/$sheet/$kind.diff" 2>&1 | tail -3)
  fi
  (cd "$dest" && git apply "$W/patches/$sheet/tests.diff")
  echo "built $dest"
}
for k in base gold candidate; do
  build P17 d01709aae21de9cd2565b9c52f32732ea28a2d98 $k
  build W26 d01709aae21de9cd2565b9c52f32732ea28a2d98 $k
  build P27 bc04941bf811d1ea2c79fb7fc20457ed2c7e3410 $k
  build W50 bc04941bf811d1ea2c79fb7fc20457ed2c7e3410 $k
  build W09 5a8e8f80bb82a867eab7e4d9d099f21d0a976d22 $k
  build P04 06fd4df41afb5aa1d681b853c3c08d8c688ca3a5 $k
done
