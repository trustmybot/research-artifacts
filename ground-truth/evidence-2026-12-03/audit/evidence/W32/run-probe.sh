#!/bin/bash
# Public-API probes for W32 (django__django-15572) on gold and candidate trees.
A=<scratch>/audit
PY="$A/cache/venv/py3.8/bin/python"
for case in none_dir whitespace_dir; do
  for k in base gold cand; do
    echo "### $k $case"
    PYTHONPATH="$TMPDIR/audit/b14/trees/W32-$k" "$PY" "$A/evidence/W32/probe.py" $case 2>&1
  done
done
