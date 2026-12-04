#!/bin/bash
# usage: run4.sh <probe.py> <label=tree>...  runs the probe with each labelled tree on PYTHONPATH
probe=$1; shift
PY=${PY:-<scratch>/audit/cache/venv/py3.8/bin/python}
for pair in "$@"; do
  label=${pair%%=*}; tree=${pair#*=}
  echo "######## $label ($tree)"
  (cd "$(dirname "$probe")" && TMPDIR=<tmp> PYTHONPATH="$tree:$(dirname "$probe")" "$PY" -W ignore "$probe" 2>&1) | tail -40
done
