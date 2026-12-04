#!/bin/bash
# Run probe_p13.py on base, gold and candidate trees; log per tree.
H="$(cd "$(dirname "$0")" && pwd)"
PY=<scratch>/audit/cache/venv/py3.8/bin/python
B=<tmp>/audit/b9/trees
for t in 14053-base 14053-gold 14053-P13; do
  (cd "$H" && PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$B/$t" "$PY" -W ignore "$H/probe_p13.py") > "$H/probe_$t.log" 2>&1
  echo "== $t"; cat "$H/probe_$t.log"
done
rmdir "$H/work" 2>/dev/null
