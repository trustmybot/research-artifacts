#!/bin/bash
# Usage: run_probe.sh <probe.py> <tree-dir> [<tree-dir> ...]
PY=<scratch>/audit/cache/venv/py3.8/bin/python
P="$1"; shift
for T in "$@"; do
  echo "=== tree $(basename $T)"
  (cd "$(dirname $P)" && PYTHONPATH="$T" $PY -W ignore "$P" 2>&1)
done
