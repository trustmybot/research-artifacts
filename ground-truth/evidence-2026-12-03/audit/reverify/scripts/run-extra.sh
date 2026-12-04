#!/bin/bash
# Usage: bash run-extra.sh <probe.py> <tree-dir> [<tree-dir> ...]  (cwd <tmp>, py3.8 venv, PYTHONPATH=<tree>)
PY=<scratch>/audit/cache/venv/py3.8/bin/python
P="$1"; shift
for T in "$@"; do
  echo "=== tree $(basename "$T")"
  (cd <tmp> && PYTHONPATH="$T" "$PY" -W ignore "$P" 2>&1)
  echo "=== exit $?"
done
