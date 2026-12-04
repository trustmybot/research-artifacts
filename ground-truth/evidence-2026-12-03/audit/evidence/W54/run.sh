#!/bin/bash
# Re-run: bash run.sh  (trees from setup_tree.sh at $TMPDIR/audit/b4/W54/{gold,cand}, shared cache py3.8 venv with docutils)
B=$TMPDIR/audit/b4; H=$(cd "$(dirname "$0")" && pwd)
for t in gold cand; do echo "===== $t tests"; bash $H/runt.sh $B/W54/$t admin_docs | grep -E "(ok|FAIL|ERROR)$|^Ran|^OK|^FAILED|Error:"; echo "===== $t probe"; PYTHONPATH=$B/W54/$t <scratch>/audit/cache/venv/py3.8/bin/python $H/probe.py 2>&1; done
