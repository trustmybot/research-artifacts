#!/bin/bash
# Run probe_w33.py on base, gold and candidate trees; log per tree.
H="$(cd "$(dirname "$0")" && pwd)"
PY=<scratch>/audit/cache/venv/py3.8/bin/python
B=<tmp>/audit/b5/trees
for t in W33-base W33-gold W33-candidate; do
  (cd "$H" && PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$B/$t:$H" "$PY" -W ignore "$H/probe_w33.py") > "$H/probe_$t.log" 2>&1
  echo "== $t"; cat "$H/probe_$t.log"
done
