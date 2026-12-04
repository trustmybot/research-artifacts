#!/bin/bash
# django__django-13297 (P19). One command: bash run.sh > run.log 2>&1
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/build.sh"
source "$HERE/common.sh"
for t in gold P19 base; do
  echo; echo "################ SWE-ABS generic_views.test_lazy_url_kwargs on $t"
  run_django_tests "$WORK/13297-$t" generic_views.test_lazy_url_kwargs | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold P19; do
  echo; echo "################ existing suites generic_views model_fields lookup on $t"
  run_django_tests "$WORK/13297-$t" generic_views model_fields lookup | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in gold P19 base; do
  echo; echo "################ probe_13297.py on $t"
  run_probe "$WORK/13297-$t" "$HERE/probe_13297.py"
done
