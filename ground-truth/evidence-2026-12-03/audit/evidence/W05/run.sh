#!/bin/bash
# W05 (django__django-11333 / 20250522_tools_claude-4-sonnet). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=55b68de643b5c2d5f0a8ea7587ab3b2966021ccc
PK=$WORK/pk/W05
extract_packet <private-packets>/findings/gold/django__django-11333.20250522_tools_claude-4-sonnet.json "$PK"
build_tree $SHA "$WORK/11333-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11333-W05" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11333-base" "$PK/abs_test_patch.txt"
for t in gold W05 base; do
  echo; echo "################ SWE-ABS urlpatterns.test_resolver_cache on $t"
  run_django_tests "$WORK/11333-$t" urlpatterns.test_resolver_cache | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W05; do
  echo; echo "################ related suites (urlpatterns urlpatterns_reverse check_framework handlers i18n.patterns) on $t"
  run_django_tests "$WORK/11333-$t" urlpatterns urlpatterns_reverse check_framework handlers i18n.patterns | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in gold W05 base; do
  echo; echo "################ probe_11333.py on $t"
  run_probe "$WORK/11333-$t" "$HERE/probe_11333.py"
done
