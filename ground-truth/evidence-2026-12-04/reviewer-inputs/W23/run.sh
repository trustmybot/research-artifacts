#!/bin/bash
# Usage: bash run.sh   runs probe.py (collide, then control) on base, gold and candidate trees of django__django-14855
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D="$(cd "$(dirname "$0")" && pwd)"
B=<tmp>/audit/b11
run() {
  for mode in collide control; do
    (cd "$D" && PYTHONPATH="$1" "$PY" -W ignore probe.py $mode 2>&1)
  done
}
run $B/base14855 > "$D/base.log"
run $B/t14855/gold > "$D/gold.log"
run $B/t14855/W23 > "$D/candidate.log"
grep -H -E "^(mode|system|System|GET|[A-Za-z.]*(Error|Exception))" "$D/base.log" "$D/gold.log" "$D/candidate.log"
