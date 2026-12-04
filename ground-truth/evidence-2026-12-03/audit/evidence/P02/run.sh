#!/bin/bash
# Re-run: bash run.sh  (needs trees built by setup_tree.sh under $TMPDIR/audit/b4/P02/{gold,cand} and venv38)
B=$TMPDIR/audit/b4; H=$(cd "$(dirname "$0")" && pwd)
echo "== source diff gold vs candidate (django/)"; diff -r $B/P02/gold/django $B/P02/cand/django
for t in gold cand; do echo "== $t tests"; bash $H/runt.sh $B/P02/$t model_enums | grep -E "(ok|FAIL|ERROR)$|^Ran|^OK|^FAILED"; echo "== $t probe"; PYTHONPATH=$B/P02/$t <scratch>/audit/cache/venv/py3.8/bin/python $H/probe.py 2>&1; done
