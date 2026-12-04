#!/bin/bash
# django__django-13112: P22 and W49. One command: bash run.sh > run.log 2>&1   (builds trees first via build.sh)
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/build.sh"
source "$HERE/common.sh"
for t in gold P22 W49 base; do
  echo; echo "################ SWE-ABS migrations.test_mixed_case_app_label on $t"
  run_django_tests "$WORK/13112-$t" migrations.test_mixed_case_app_label | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold P22 W49; do
  echo; echo "################ existing suites field_deconstruction migrations model_fields on $t"
  run_django_tests "$WORK/13112-$t" field_deconstruction migrations model_fields | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
echo; echo "################ diff of django/ between gold and P22"
diff -r "$WORK/13112-gold/django" "$WORK/13112-P22/django" || true
for t in gold P22 W49 base; do
  echo; echo "################ probe_13112.py on $t"
  run_probe "$WORK/13112-$t" "$HERE/probe_13112.py"
done
