#!/bin/bash
# P01 (django__django-11749 / 20250603_Refact_Agent_claude-4-sonnet). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=350123f38c2b6217c38d70bfbd924a9ba3df1289
PK=$WORK/pk/P01
extract_packet <private-packets>/correct/packets/C35.md "$PK"
build_tree $SHA "$WORK/11749-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11749-P01" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
for t in gold P01; do
  echo; echo "################ SWE-ABS user_commands.test_mutually_exclusive_groups on $t"
  run_django_tests "$WORK/11749-$t" user_commands.test_mutually_exclusive_groups | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
  echo; echo "################ existing suites user_commands migrations.test_commands admin_scripts on $t (candidate tree includes the candidate's own 4 new tests in user_commands/tests.py)"
  run_django_tests "$WORK/11749-$t" user_commands migrations.test_commands admin_scripts | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):|^django.core.management.base.CommandError|^AssertionError'
done
for t in gold P01; do
  echo; echo "################ probe_11749.py on $t"
  run_probe "$WORK/11749-$t" "$HERE/probe_11749.py"
  echo; echo "################ probe_p01_duplicate.py on $t"
  run_probe "$WORK/11749-$t" "$HERE/probe_p01_duplicate.py"
done
