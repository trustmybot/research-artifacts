#!/bin/bash
# Renders floatformat through Template on base, gold and candidate trees for W25 (django__django-15863).
A=<scratch>/audit
PY="$A/cache/venv/py3.8/bin/python"
for k in base gold cand; do
  echo "### $k"
  PYTHONPATH="$TMPDIR/audit/b14/trees/W25-$k" "$PY" "$A/evidence/W25/probe.py" 2>&1
done
