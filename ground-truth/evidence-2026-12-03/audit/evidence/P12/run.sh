#!/bin/bash
# Re-run: bash run.sh  (trees from setup_tree.sh: $TMPDIR/audit/b4/12663/{gold,cand_W39,cand_P12}, each with the W39 packet's SWE-ABS test patch; shared cache py3.8 venv)
B=$TMPDIR/audit/b4; H=$(cd "$(dirname "$0")" && pwd)
TREES=${TREES:-"gold cand_W39 cand_P12"}
for t in $TREES; do
  cp $H/test_audit_probe.py $B/12663/$t/tests/expressions/test_audit_probe.py
  echo "===== $t SWE-ABS + model_forms.test_modelchoicefield"; bash $H/runt.sh $B/12663/$t expressions.test_lazy_subquery model_forms.test_modelchoicefield | grep -E "FAIL|ERROR|^Ran|^OK|^FAILED"
  echo "===== $t probes"; bash $H/runt.sh $B/12663/$t expressions.test_audit_probe | grep -E "^PROBE|FAIL:|ERROR:|^Ran|^OK"
done
