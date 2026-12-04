#!/bin/bash
# Re-run: bash run.sh  (trees from setup_tree.sh at $TMPDIR/audit/b4/P10/{gold,cand}, shared cache py3.8 venv)
B=$TMPDIR/audit/b4; H=$(cd "$(dirname "$0")" && pwd)
for t in gold cand; do echo "===== $t tests"; bash $H/runt.sh $B/P10/$t migrations.test_nested_qualname migrations.test_writer migrations.test_autodetector | grep -E "test_nested_qualname|FAIL|ERROR|^Ran|^OK|^FAILED|^- |^\+ "; echo "===== $t probe"; PYTHONPATH=$B/P10/$t <scratch>/audit/cache/venv/py3.8/bin/python $H/probe.py 2>&1; done
