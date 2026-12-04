#!/bin/bash
# Usage: run_tests.sh <tree-name> [test labels...]  (py3.8 venv, SQLite default settings)
T="$TMPDIR/audit/b12/trees/$1"; shift
PY=<scratch>/audit/cache/venv/py3.8/bin/python
cd "$T/tests" || exit 2
echo "### tree=$T labels=$*"
PYTHONPATH="$T" $PY -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1
echo "### exit=$?"
