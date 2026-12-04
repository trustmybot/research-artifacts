#!/bin/bash
# W35 (django__django-13401 / 20250519_trae). One command: bash run.sh > run_output.txt
source "$(dirname "$0")/common.sh"
SHA=453967477e3ddae704cd739eac2449c0e13d464c
PK=$WORK/pk/W35
extract_packet <private-packets>/findings/gold/django__django-13401.20250519_trae.json "$PK"
build_tree $SHA "$WORK/13401-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13401-W35" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
for t in gold W35; do
  echo; echo "################ SWE-ABS model_fields.test_field_ordering_equality on $t"
  run_django_tests "$WORK/13401-$t" model_fields.test_field_ordering_equality | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'
done
for t in gold W35; do
  echo; echo "################ related suites (model_fields model_inheritance model_forms migrations invalid_models_tests model_meta) on $t"
  run_django_tests "$WORK/13401-$t" model_fields model_inheritance model_forms migrations invalid_models_tests model_meta | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
done
for t in gold W35; do
  echo; echo "################ probe_13401.py on $t"
  run_probe "$WORK/13401-$t" "$HERE/probe_13401.py"
done
