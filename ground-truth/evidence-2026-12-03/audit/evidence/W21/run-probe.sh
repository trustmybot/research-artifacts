#!/bin/bash
# Public-API probes of QuerySet.update() through MTI children for W21 (django__django-15563) on base, gold and candidate.
A=<scratch>/audit
for k in base gold cand; do
  /bin/cp -f "$A/evidence/W21/test_b14_probe.py" "$TMPDIR/audit/b14/trees/W21-$k/tests/model_inheritance_regress/test_b14_probe.py"
  bash "$A/evidence/b14/run-tests.sh" W21 $k model_inheritance_regress.test_b14_probe model_inheritance 2>&1 | grep -E "###|PROBE|^OK|^FAILED|Error"
done
