#!/bin/bash
# Usage: run.sh <probe.py> <tree>...   runs probe with each tree on PYTHONPATH (py3.8)
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D="$(cd "$(dirname "$0")" && pwd)"
P="$1"; shift
for T in "$@"; do
  echo "=== tree $T"
  (cd "$D" && TMPDIR=<tmp> PYTHONPATH="$T:$D" "$PY" -W ignore "$P" 2>&1)
done
