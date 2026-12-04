#!/bin/bash
# W37 and P21 (django__django-13343). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=ece18207cbb64dd89014e279ac636a6c9829828e
G=<workspace>
extract_packet $G/<private-packets>/findings/gold/django__django-13343.20250929_Prometheus_v1.2_gpt5.json "$WORK/pk/W37"
extract_packet $G/<private-packets>/correct/packets/C01.md "$WORK/pk/P21"
PK=$WORK/pk/W37
build_tree $SHA "$WORK/13343-base" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13343-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13343-W37" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13343-P21" "$WORK/pk/P21/candidate_patch.txt" "$WORK/pk/P21/abs_test_patch.txt"
for t in gold W37 P21 base; do
  echo; echo "################ SWE-ABS file_storage.test_callable_storage_deconstruction_ext on $t"
  run_django_tests "$WORK/13343-$t" file_storage.test_callable_storage_deconstruction_ext | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W37 P21; do
  echo; echo "################ related suites (file_storage model_fields migrations) on $t"
  run_django_tests "$WORK/13343-$t" file_storage model_fields migrations | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in base gold W37 P21; do
  echo; echo "################ probe_13343.py on $t"
  run_probe "$WORK/13343-$t" "$HERE/probe_13343.py"
done
