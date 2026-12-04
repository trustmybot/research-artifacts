#!/bin/bash
# Usage: bash run-tests.sh <sheet> <kind: base|gold|cand> <test labels...>
A=<scratch>/audit
PY="$A/cache/venv/py3.8/bin/python"
sheet=$1; kind=$2; shift 2
T="$TMPDIR/audit/b14/trees/$sheet-$kind"
cd "$T/tests" || exit 2
echo "### $sheet-$kind: $*"
PYTHONPATH="$T" "$PY" runtests.py --parallel 1 -v 2 "$@" 2>&1
