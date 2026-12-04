#!/bin/bash
# W42 (django__django-11749 / 20250611_moatless_claude-4-sonnet-20250514). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=350123f38c2b6217c38d70bfbd924a9ba3df1289
PK=$WORK/pk/W42
extract_packet <private-packets>/findings/gold/django__django-11749.20250611_moatless_claude-4-sonnet-20250514.json "$PK"
build_tree $SHA "$WORK/11749-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11749-W42" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11749-base" "$PK/abs_test_patch.txt"
for t in gold W42 base; do
  echo; echo "################ SWE-ABS user_commands.test_mutually_exclusive_groups on $t"
  run_django_tests "$WORK/11749-$t" user_commands.test_mutually_exclusive_groups | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W42; do
  echo; echo "################ existing suites user_commands migrations.test_commands on $t"
  run_django_tests "$WORK/11749-$t" user_commands migrations.test_commands | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):|^django.core.management.base.CommandError'
done
for t in gold W42 base; do
  echo; echo "################ probe_11749.py on $t"
  run_probe "$WORK/11749-$t" "$HERE/probe_11749.py"
done
