#!/bin/bash
# Run the SWE-ABS model_forms callback tests on gold and candidate trees, under py3.8 and py3.10.
source "$(dirname "$0")/common.sh"
for py in py3.8 py3.10; do
  PY=$AUDIT/cache/venv/$py/bin/python
  for t in gold cand; do
    echo "=================== $py $t"
    run_django_tests "$WORK/W52/$t" model_forms.tests.FormfieldCallbackPrecedenceTests model_forms.tests.FormFieldCallbackTests | grep -E "^(test_|Ran|OK|FAILED|TypeError|AssertionError|ERROR|FAIL)"
  done
done
