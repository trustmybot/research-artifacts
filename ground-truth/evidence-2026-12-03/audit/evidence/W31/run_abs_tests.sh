#!/bin/bash
# Usage: run_abs_tests.sh <workdir> <tree> [test labels...]
# Runs tests/runtests.py in <workdir>/trees/<tree> with PYTHONPATH=<tree>, SQLite settings.
W="$1"; T="$2"; shift 2
cd "$W/trees/$T/tests" || exit 2
echo "### tree=$T labels=$*"
PYTHONPATH="$W/trees/$T" "$W/venv38/bin/python" -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1
echo "### exit=$?"
