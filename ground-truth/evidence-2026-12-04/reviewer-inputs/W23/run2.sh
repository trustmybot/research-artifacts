#!/bin/bash
# Usage: bash run.sh   runs probe2.py (collide, then control) on base, gold and candidate trees of django__django-14855
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D="$(cd "$(dirname "$0")" && pwd)"
B=<tmp>/audit/b11
run() {
  for mode in collide_default; do
    (cd "$D" && PYTHONPATH="$1" "$PY" -W ignore probe2.py $mode 2>&1)
  done
}
run $B/base14855 > "$D/base2.log"
run $B/t14855/gold > "$D/gold2.log"
run $B/t14855/W23 > "$D/candidate2.log"
grep -H -E "^(mode|system|System|GET|[A-Za-z.]*(Error|Exception))" "$D/base2.log" "$D/gold2.log" "$D/candidate2.log"
