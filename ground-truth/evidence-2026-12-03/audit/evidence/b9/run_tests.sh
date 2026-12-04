#!/bin/bash
# Usage: bash run_tests.sh <tree> [test labels...]
# Runs tests/runtests.py in $TMPDIR/audit/b9/trees/<tree> with PYTHONPATH=<tree>, SQLite (default test settings), shared py3.8 venv.
A=<scratch>/audit
W="$TMPDIR/audit/b9"
T="$1"; shift
cd "$W/trees/$T/tests" || exit 2
echo "### tree=$T labels=$*"
PYTHONPATH="$W/trees/$T" "$A/cache/venv/py3.8/bin/python" -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1
echo "### exit=$?"
