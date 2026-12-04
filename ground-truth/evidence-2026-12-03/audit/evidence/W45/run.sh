#!/bin/bash
# django__django-13315 (W45). One command: bash run.sh > run.log 2>&1
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/build.sh"
source "$HERE/common.sh"
for t in gold W45 base; do
  echo; echo "################ SWE-ABS model_forms.test_limit_choices_to_no_duplicates on $t"
  run_django_tests "$WORK/13315-$t" model_forms.test_limit_choices_to_no_duplicates | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W45; do
  echo; echo "################ existing suites model_forms admin_widgets model_fields on $t"
  run_django_tests "$WORK/13315-$t" model_forms admin_widgets model_fields | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in gold W45 base; do
  echo; echo "################ probe_13315.py on $t"
  run_probe "$WORK/13315-$t" "$HERE/probe_13315.py"
done
