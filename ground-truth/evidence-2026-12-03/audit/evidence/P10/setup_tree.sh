#!/bin/bash
# usage: setup_tree.sh <sha> <dest> [patch...]   extracts django@sha into dest and applies patches with git apply
set -e
sha=$1; dest=$2; shift 2
B=$TMPDIR/audit/b4
[ -d "$dest" ] && { echo "exists $dest"; exit 0; }
mkdir -p "$dest"
tar -xzf <scratch>/audit/cache/django/django-$sha.tar.gz -C "$dest" --strip-components=1
for p in "$@"; do (cd "$dest" && git apply --verbose "$p" 2>&1 | tail -3) || { echo "APPLY FAIL $p"; exit 1; }; done
echo "built $dest"
