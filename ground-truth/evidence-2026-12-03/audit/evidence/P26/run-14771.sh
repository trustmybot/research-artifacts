#!/bin/bash
# Usage: bash run-14771.sh   (re-builds gold, P26 and W38 trees of django__django-14771 and runs tests + probe)
source "$(dirname "$0")/common.sh"
SHA=4884a87e022056eda10534c13d74e49b8cdda632
PK=$WORK/pk
T=$WORK/t14771
extract_packet <private-packets>/correct/packets/C16.md $PK/P26
extract_packet <private-packets>/findings/gold/django__django-14771.20251205_sonar-foundation-agent_claude-opus-4-5.json $PK/W38

build_tree $SHA $T/gold $PK/P26/gold_patch.txt $PK/P26/abs_test_patch.txt
build_tree $SHA $T/P26 $PK/P26/candidate_patch.txt $PK/P26/abs_test_patch.txt
build_tree $SHA $T/W38 $PK/W38/candidate_patch.txt $PK/P26/abs_test_patch.txt

for tree in gold P26 W38; do
  echo "===== SWE-ABS utils_tests.test_autoreload_xoptions + utils_tests.test_autoreload on $tree"
  run_django_tests $T/$tree utils_tests.test_autoreload_xoptions utils_tests.test_autoreload | grep -E "(FAIL|ERROR|xoptions)|^Ran|^OK|^FAILED|Error:" | sed 's/^/  /'
done
for tree in gold P26 W38; do
  echo "===== probe on $tree (python -X utf8 -X foo=bar -W ignore::DeprecationWarning)"
  (cd $WORK && PYTHONPATH=$T/$tree "$PY" -X utf8 -X foo=bar -W ignore::DeprecationWarning "$HERE/probe_14771.py" 2>&1) || true
done
