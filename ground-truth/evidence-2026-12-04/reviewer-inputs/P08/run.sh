#!/bin/bash
# Usage: bash run.sh   runs probe.py (five variants) on base, gold and candidate trees of django__django-15268
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D="$(cd "$(dirname "$0")" && pwd)"
B=<tmp>/audit/b12/trees
run() {
  for variant in elidable_subclass elidable_subclass_full stock runpython_between custom_op_between; do
    (cd "$D" && PYTHONPATH="$1" "$PY" -W ignore probe.py $variant 2>&1)
    echo
  done
}
run $B/15268-base > "$D/base.log"
run $B/15268-gold > "$D/gold.log"
run $B/15268-P08 > "$D/candidate.log"
wc -l "$D/base.log" "$D/gold.log" "$D/candidate.log"
