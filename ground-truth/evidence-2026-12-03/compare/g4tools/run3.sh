#!/bin/bash
# usage: run3.sh <probe.py> <py-version> label=tree [label=tree ...]
PROBE=$1; PYV=$2; shift 2
PY=<scratch>/audit/cache/venv/$PYV/bin/python
export TMPDIR=<tmp>
for pair in "$@"; do
  label=${pair%%=*}; tree=${pair#*=}
  echo "===== $label ($tree)"
  (cd <scratch>/compare/g4tools && PYTHONPATH="$tree" "$PY" -W ignore "$PROBE" "$tree" 2>&1)
done
