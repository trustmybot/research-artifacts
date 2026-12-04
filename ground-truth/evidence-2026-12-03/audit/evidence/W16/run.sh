#!/bin/bash
# Re-run: bash run.sh  (trees from setup_tree.sh at $TMPDIR/audit/b4/W16/{gold,cand}; shared cache py3.8 venv)
B=$TMPDIR/audit/b4; H=$(cd "$(dirname "$0")" && pwd)
for t in gold cand; do
  cp $H/test_audit_probe.py $B/W16/$t/tests/model_inheritance_regress/test_audit_probe.py
  echo "===== $t SWE-ABS + suites"; bash $H/runt.sh $B/W16/$t model_inheritance_regress.test_pk_reset_extended model_inheritance_regress model_inheritance basic | grep -E "test_pk_reset_extended|FAIL|ERROR|^Ran|^OK|^FAILED|Error:"
  echo "===== $t probes"; bash $H/runt.sh $B/W16/$t model_inheritance_regress.test_audit_probe | grep -E "^PROBE|FAIL|ERROR|^Ran|^OK"
done
