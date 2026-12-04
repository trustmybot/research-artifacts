#!/bin/bash
# Run the SWE-ABS save-as-new tests and the admin probe (real change page + POST) on base, gold and candidate.
source "$(dirname "$0")/../W52/common.sh"
PY=$AUDIT/cache/venv/py3.10/bin/python
for t in gold cand; do
  echo "=================== tests $t"
  run_django_tests "$WORK/W40/$t" admin_views.test_templatetags_save_as_new | grep -E "(\.\.\. |^Ran|^OK|^FAILED|AssertionError)"
done
for t in base gold cand; do
  echo "=================== probe $t"
  run_probe "$WORK/W40/$t" "$(cd "$(dirname "$0")" && pwd)/probe.py"
done
