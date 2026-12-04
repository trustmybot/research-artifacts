#!/bin/bash
# Usage: bash run_probe.sh <probe.py> <tree> [<tree> ...]
# Runs the probe once per tree with PYTHONPATH=$TMPDIR/audit/b9/trees/<tree>, cwd = a fresh empty dir, shared py3.8 venv.
A=<scratch>/audit
W="$TMPDIR/audit/b9"
P="$1"; shift
for T in "$@"; do
  echo "=== tree $T"
  D=$(mktemp -d "$W/run.XXXXXX")
  (cd "$D" && PYTHONPATH="$W/trees/$T" "$A/cache/venv/py3.8/bin/python" -W ignore "$P" 2>&1)
  echo "=== exit $?"
done
