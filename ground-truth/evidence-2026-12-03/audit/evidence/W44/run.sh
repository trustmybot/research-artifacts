#!/bin/bash
# W44 (django__django-11734 / 20251120_livesweagent_gemini-3-pro-preview). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=999891bd80b3d02dd916731a7a239e1036174885
PK=$WORK/pk/W44
extract_packet <private-packets>/findings/gold/django__django-11734.20251120_livesweagent_gemini-3-pro-preview.json "$PK"
build_tree $SHA "$WORK/11734-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11734-W44" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11734-base" "$PK/abs_test_patch.txt"
for t in gold W44 base; do
  echo; echo "################ SWE-ABS queries.test_outerref_exclude on $t"
  run_django_tests "$WORK/11734-$t" queries.test_outerref_exclude | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:|^[-+?] ' | grep -v '^  Applying'
done
for t in gold W44 base; do
  cp "$HERE/test_w44_probe.py" "$WORK/11734-$t/tests/queries/test_w44_probe.py"
  echo; echo "################ probe test_w44_probe on $t"
  run_django_tests "$WORK/11734-$t" queries.test_w44_probe | grep -vE '^ *(Creating|Destroying|Cloning|Operations|Apply|Synchroniz|Running|System check|Importing|Testing against|Skipping setup)'
done
