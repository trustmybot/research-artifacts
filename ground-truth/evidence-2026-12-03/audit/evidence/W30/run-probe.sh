#!/bin/bash
# Public-API probes of multiple FilteredRelations on one relation for W30 (django__django-15554) on base, gold and candidate.
A=<scratch>/audit
for k in base gold cand; do
  /bin/cp -f "$A/evidence/W30/test_b14_probe.py" "$TMPDIR/audit/b14/trees/W30-$k/tests/filtered_relation/test_b14_probe.py"
  bash "$A/evidence/b14/run-tests.sh" W30 $k filtered_relation.test_b14_probe 2>&1 | grep -E "###|PROBE|^OK|^FAILED|Error"
done
