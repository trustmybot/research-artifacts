#!/bin/bash
# Runs the SWE-ABS test module for django__django-11815 on gold and both candidates.
B=${B:-$TMPDIR/audit/b3}
for t in gold P30 W18; do
  echo "=== tree $t"
  (cd $B/trees/11815/$t/tests && PYTHONPATH=$B/trees/11815/$t PYTHONDONTWRITEBYTECODE=1 \
    $B/venv38/bin/python runtests.py --settings=test_sqlite --parallel=1 -v 2 migrations.test_writer_ext 2>&1)
done
