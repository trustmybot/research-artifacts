#!/bin/bash
# Usage: run_probe.sh <probe.py> <tree-name> [<tree-name> ...]  (trees under $TMPDIR/audit/b12/trees)
PY=<scratch>/audit/cache/venv/py3.8/bin/python
P="$1"; shift
for N in "$@"; do
  T="$TMPDIR/audit/b12/trees/$N"
  echo "=== tree $N"
  (cd "$TMPDIR" && PYTHONPATH="$T" $PY -W ignore "$P" 2>&1)
done
