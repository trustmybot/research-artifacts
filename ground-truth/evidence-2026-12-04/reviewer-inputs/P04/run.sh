#!/bin/bash
# Usage: bash run.sh
# Runs probe.py on the base, gold and candidate trees of django__django-14351.
S=<scratch>
D="$(cd "$(dirname "$0")" && pwd)"
T=<tmp>/audit/b10/trees
PY=$S/audit/cache/venv/py3.8/bin/python
for name in base gold candidate; do
  (cd "$D" && "$PY" -W ignore probe.py "$T/P04-$name" > "$D/$name.log" 2>&1)
  echo "== $name"; cat "$D/$name.log"
done
