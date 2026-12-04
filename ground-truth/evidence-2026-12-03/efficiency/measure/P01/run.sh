#!/bin/bash
# Run probe_p01.py on base, gold and candidate trees; log per tree.
H="$(cd "$(dirname "$0")" && pwd)"
PY=<scratch>/audit/cache/venv/py3.8/bin/python
B=<tmp>/audit/b2/t11749
for t in base gold P01; do
  (cd "$H" && PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$B/$t" "$PY" -W ignore "$H/probe_p01.py") > "$H/probe_$t.log" 2>&1
  echo "== $t"; cat "$H/probe_$t.log"
done
