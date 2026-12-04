#!/bin/bash
# W55 (django__django-13569 / 20251014_Lingxi_kimi_k2). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=257f8495d6c93e30ab0f52af4c488d7344bcf112
PK=$WORK/pk/W55
extract_packet <private-packets>/findings/gold/django__django-13569.20251014_Lingxi_kimi_k2.json "$PK"
build_tree $SHA "$WORK/13569-base" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13569-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13569-W55" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
for t in gold W55 base; do
  echo; echo "################ SWE-ABS aggregation.test_random_group_by on $t"
  run_django_tests "$WORK/13569-$t" aggregation.test_random_group_by | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W55; do
  echo; echo "################ related suites (aggregation aggregation_regress ordering expressions db_functions queries) on $t"
  run_django_tests "$WORK/13569-$t" aggregation aggregation_regress ordering expressions db_functions queries | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in base gold W55; do
  echo; echo "################ probe_13569.py on $t"
  run_probe "$WORK/13569-$t" "$HERE/probe_13569.py"
done
