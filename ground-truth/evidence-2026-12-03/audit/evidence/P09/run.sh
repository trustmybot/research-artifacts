#!/bin/bash
# django__django-13158: P09 and W03 at the dossier base_commit. One command: bash run.sh > run.log 2>&1
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/build.sh"
source "$HERE/common.sh"
for t in gold P09 W03 base; do
  echo; echo "################ SWE-ABS queries.test_combined_none on $t"
  run_django_tests "$WORK/13158-$t" queries.test_combined_none | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold P09 W03; do
  echo; echo "################ existing suites queries model_forms on $t"
  run_django_tests "$WORK/13158-$t" queries model_forms | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in gold P09 W03 base; do
  echo; echo "################ probe_13158.py on $t"
  run_probe "$WORK/13158-$t" "$HERE/probe_13158.py"
done
