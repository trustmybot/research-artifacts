#!/bin/bash
# W48 (django__django-13449 / 20251014_Lingxi_kimi_k2). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=2a55431a5678af52f669ffe7dff3dd0bd21727f8
PK=$WORK/pk/W48
extract_packet <private-packets>/findings/gold/django__django-13449.20251014_Lingxi_kimi_k2.json "$PK"
build_tree $SHA "$WORK/13449-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13449-W48" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
for t in gold W48; do
  echo; echo "################ SWE-ABS expressions_window.test_window_decimal on $t"
  run_django_tests "$WORK/13449-$t" expressions_window.test_window_decimal | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W48; do
  echo; echo "################ related suites (expressions_window aggregation aggregation_regress expressions db_functions) on $t"
  run_django_tests "$WORK/13449-$t" expressions_window aggregation aggregation_regress expressions db_functions | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):|Error:'
done
for t in gold W48; do
  echo; echo "################ probe_13449.py on $t"
  run_probe "$WORK/13449-$t" "$HERE/probe_13449.py"
done
