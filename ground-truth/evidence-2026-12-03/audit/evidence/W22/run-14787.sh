#!/bin/bash
# Usage: bash run-14787.sh   (re-builds gold and W22 trees of django__django-14787 and runs tests + probe)
source "$(dirname "$0")/common.sh"
SHA=004b4620f6f4ad87261e149898940f2dcd5757ef
PK=$WORK/pk
T=$WORK/t14787
extract_packet <private-packets>/findings/gold/django__django-14787.20250603_Refact_Agent_claude-4-sonnet.json $PK/W22

build_tree $SHA $T/base
build_tree $SHA $T/gold $PK/W22/gold_patch.txt $PK/W22/abs_test_patch.txt
build_tree $SHA $T/W22 $PK/W22/candidate_patch.txt
cp $T/base/tests/decorators/tests.py $T/W22/tests/decorators/tests.py
(cd $T/W22 && patch -p1 --no-backup-if-mismatch -s < $PK/W22/abs_test_patch.txt)

for tree in gold W22; do
  echo "===== SWE-ABS decorators.test_method_decorator_wrapper_assignments + decorators on $tree"
  run_django_tests $T/$tree decorators | grep -E "(FAIL|ERROR|wrapper_assignments)|^Ran|^OK|^FAILED|Error:" | sed 's/^/  /'
done
for tree in gold W22; do
  echo "===== probe on $tree"
  (cd $WORK && PYTHONPATH=$T/$tree "$PY" "$HERE/probe_14787.py" 2>&1) || true
done
