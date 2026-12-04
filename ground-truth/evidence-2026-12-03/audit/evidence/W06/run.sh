#!/bin/bash
# Run the SWE-ABS violation_error_code tests and the public-API probe on gold and candidate (py3.10, SQLite).
source "$(dirname "$0")/../W52/common.sh"
PY=$AUDIT/cache/venv/py3.10/bin/python
for t in gold cand; do
  echo "=================== tests $t"
  run_django_tests "$WORK/W06/$t" constraints.test_violation_error_code_extra constraints | grep -E "(\.\.\. (FAIL|ERROR)|^Ran|^OK|^FAILED|AssertionError)"
done
for t in gold cand; do
  echo "=================== probe $t"
  run_probe "$WORK/W06/$t" "$(cd "$(dirname "$0")" && pwd)/probe.py"
done
