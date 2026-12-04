#!/bin/bash
# Usage: run_extra.sh <probe.py> <tree> [<tree> ...]   Runs a probe on each tree with the py3.8 venv (or $PY).
PY=${PY:-<scratch>/audit/cache/venv/py3.8/bin/python}
export TMPDIR=<tmp>
P="$1"; shift
for T in "$@"; do
  echo "=== tree $(basename "$T")"
  (cd "$T/tests" 2>/dev/null || cd "$T"; PYTHONPATH="$T:$T/tests" "$PY" -W ignore "$P" 2>&1)
done
