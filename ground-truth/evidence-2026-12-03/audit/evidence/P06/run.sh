#!/bin/bash
# get_FOO_display probes and SWE-ABS tests for django__django-11999 on base, gold, P06 and W15.
HERE=$(cd "$(dirname "$0")" && pwd)
B=${B:-$TMPDIR/audit/b3}
for t in base gold P06 W15; do
  echo "=== probe tree $t"
  PYTHONPATH=$B/trees/11999/$t $B/venv38/bin/python "$HERE/probe_get_display.py"
done
for t in gold P06 W15; do
  echo "=== SWE-ABS tests tree $t"
  (cd $B/trees/11999/$t/tests && PYTHONPATH=$B/trees/11999/$t PYTHONDONTWRITEBYTECODE=1 \
    $B/venv38/bin/python runtests.py --settings=test_sqlite --parallel=1 -v 2 \
    model_fields.test_overriding_get_field_display 2>&1)
done
