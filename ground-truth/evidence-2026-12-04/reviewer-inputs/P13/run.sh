#!/bin/bash
# Usage: bash run.sh
# Runs collectstatic on two CSS files that import each other, on the base, gold
# and candidate trees of django__django-14053.
S=<scratch>
D="$(cd "$(dirname "$0")" && pwd)"
T=<tmp>/audit/b9/trees
PY=$S/audit/cache/venv/py3.8/bin/python
export PROBE_WORK="${TMPDIR:-/tmp}/p13work"
for name in base gold P13; do
  out="$D/$name.log"
  [ "$name" = P13 ] && out="$D/candidate.log"
  (cd "$D" && PYTHONPATH="$T/14053-$name" "$PY" -W ignore probe.py "$name" > "$out" 2>&1)
  echo "== $name"; cat "$out"
done
