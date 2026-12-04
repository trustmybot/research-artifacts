#!/bin/bash
# Delete-cascade probes and SWE-ABS tests for django__django-11885 on base, gold and W14.
# Trees: $TMPDIR/audit/b3/trees/11885/{base,gold,W14}, built by evidence/P30/setup_trees.sh.
HERE=$(cd "$(dirname "$0")" && pwd)
B=${B:-$TMPDIR/audit/b3}
for t in base gold W14; do
  echo "=== probe tree $t"
  PYTHONPATH=$B/trees/11885/$t PYTHONDONTWRITEBYTECODE=1 $B/venv38/bin/python "$HERE/probe_delete.py"
done
for t in gold W14; do
  echo "=== SWE-ABS tests tree $t"
  (cd $B/trees/11885/$t/tests && PYTHONPATH=$B/trees/11885/$t PYTHONDONTWRITEBYTECODE=1 \
    $B/venv38/bin/python runtests.py --settings=test_sqlite --parallel=1 -v 2 \
    delete.test_combined_fast_delete 2>&1)
done
