#!/bin/bash
# usage: run3.sh <probe.py> <base_tree> <gold_tree> <cand_tree>  runs the probe with each tree on PYTHONPATH
probe=$1; shift
PY=<scratch>/audit/cache/venv/py3.8/bin/python
for label in base gold candidate; do
  tree=$1; shift
  echo "######## $label ($tree)"
  (cd "$(dirname "$probe")" && TMPDIR=<tmp> PYTHONPATH="$tree:$(dirname "$probe")" "$PY" -W ignore "$probe" 2>&1) | tail -40
done
