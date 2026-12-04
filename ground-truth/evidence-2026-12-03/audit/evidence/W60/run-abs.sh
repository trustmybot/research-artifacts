#!/bin/bash
# Run the SWE-ABS expressions_case tests on gold and candidate (py3.8, SQLite).
source "$(dirname "$0")/../W52/common.sh"
for t in gold cand; do
  echo "=================== $t"
  run_django_tests "$WORK/W60/$t" expressions_case | grep -E "(full_when|full_match|negated_empty|Ran |^OK|^FAILED|^FAIL:|^ERROR:|AssertionError)"
done
