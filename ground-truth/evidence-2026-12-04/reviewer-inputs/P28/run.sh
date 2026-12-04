#!/bin/bash
# Usage: bash run.sh
# Runs probe.py on the base, gold and candidate trees of django__django-11265.
# Run A: Python 3.7 with its bundled SQLite 3.33 (default limit 32766), 16500 titles.
# Run B: Python 3.11, SQLite variable limit lowered to 999 (the default of every
#        SQLite release before 3.32), 500 titles.
S=<scratch>
D="$(cd "$(dirname "$0")" && pwd)"
T=<tmp>/audit/b1/trees
PY37=$S/audit/cache/venv/py3.7/bin/python
SP37=$S/audit/cache/venv/py3.7/lib/python3.7/site-packages
PY311=$S/deep/py311/bin/python
for name in base gold P28; do
  out="$D/$name.log"
  [ "$name" = P28 ] && out="$D/candidate.log"
  {
    (cd "$D" && PYTHONPATH="$T/11265-$name" "$PY37" -W ignore probe.py 16500 2>&1 | tail -4)
    (cd "$D" && PYTHONPATH="$T/11265-$name:$SP37" "$PY311" -W ignore probe.py 500 999 2>&1 | tail -4)
  } > "$out"
  echo "== $name"; cat "$out"
done
