#!/bin/bash
# W34 (django__django-13516 / 20250928_trae_doubao_seed_code). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=b7da588e883e12b8ac3bb8a486e654e30fc1c6c8
PK=$WORK/pk/W34
extract_packet <private-packets>/findings/gold/django__django-13516.20250928_trae_doubao_seed_code.json "$PK"
build_tree $SHA "$WORK/13516-base" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13516-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13516-W34" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
for t in gold W34 base; do
  echo; echo "################ SWE-ABS user_commands.test_outputwrapper_flush on $t"
  run_django_tests "$WORK/13516-$t" user_commands.test_outputwrapper_flush | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W34; do
  echo; echo "################ related suites (user_commands admin_scripts migrations) on $t"
  run_django_tests "$WORK/13516-$t" user_commands admin_scripts migrations | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in base gold W34; do
  echo; echo "################ probe_13516.py on $t"
  run_probe "$WORK/13516-$t" "$HERE/probe_13516.py"
done
