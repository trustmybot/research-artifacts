#!/bin/bash
# P18 (django__django-11333 / 20250819_ACoder). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=55b68de643b5c2d5f0a8ea7587ab3b2966021ccc
PK=$WORK/pk/P18
extract_packet <private-packets>/correct/packets/C12.md "$PK"
build_tree $SHA "$WORK/11333-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/11333-P18" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
echo; echo "################ django/ diff, candidate tree vs gold tree"
diff -ru "$WORK/11333-gold/django" "$WORK/11333-P18/django" || true
echo; echo "################ files only in candidate tree (repo root)"
diff -rq "$WORK/11333-gold" "$WORK/11333-P18" | grep -v '/django/' || true
for t in gold P18; do
  echo; echo "################ SWE-ABS urlpatterns.test_resolver_cache on $t"
  run_django_tests "$WORK/11333-$t" urlpatterns.test_resolver_cache | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
  echo; echo "################ related suites (urlpatterns urlpatterns_reverse check_framework handlers i18n.patterns) on $t"
  run_django_tests "$WORK/11333-$t" urlpatterns urlpatterns_reverse check_framework handlers i18n.patterns | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
  echo; echo "################ probe_11333.py on $t"
  run_probe "$WORK/11333-$t" "$HERE/probe_11333.py"
done
