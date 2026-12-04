#!/bin/bash
# Run probe_p28.py on base, gold and candidate trees; log per tree.
H="$(cd "$(dirname "$0")" && pwd)"
PY=<tmp>/audit/b1/venv38/bin/python
B=<tmp>/audit/b1/trees
for t in 11265-base 11265-gold 11265-P28; do
  (cd "$H" && PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$B/$t" "$PY" -W ignore "$H/probe_p28.py") > "$H/probe_$t.log" 2>&1
  echo "== $t"; cat "$H/probe_$t.log"
done
