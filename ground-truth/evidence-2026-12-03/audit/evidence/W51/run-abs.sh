#!/bin/bash
# Run the SWE-ABS annotations alias tests on gold and candidate (py3.8, SQLite), with tracebacks.
source "$(dirname "$0")/../W52/common.sh"
for t in gold cand; do
  echo "=================== $t"
  run_django_tests "$WORK/W51/$t" annotations.test_alias_in_subquery | grep -vE "^(Creating|Cloning|Destroying|  Apply|  Creat|  Run|Operations|Synchroniz|Running)"
done
