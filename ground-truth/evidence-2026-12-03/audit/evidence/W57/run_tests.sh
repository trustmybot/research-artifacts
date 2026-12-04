#!/bin/bash
# Runs the SWE-ABS test module for django__django-11848 on gold and the W57 candidate.
B=${B:-$TMPDIR/audit/b3}
for t in gold W57; do
  echo "=== tree $t"
  (cd $B/trees/11848/$t/tests && PYTHONPATH=$B/trees/11848/$t PYTHONDONTWRITEBYTECODE=1 \
    $B/venv38/bin/python runtests.py --settings=test_sqlite --parallel=1 -v 2 \
    utils_tests.test_http_rfc850_dynamic_year utils_tests.test_http 2>&1)
done
