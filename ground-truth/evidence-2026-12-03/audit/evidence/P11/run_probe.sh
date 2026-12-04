#!/bin/bash
# Re-run: bash run_probe.sh  (trees $TMPDIR/audit/b13/15278/{gold,cand_P11,cand_W04,base} built with setup_tree.sh + SWE-ABS test patch)
B=$TMPDIR/audit/b13/15278; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_P11 cand_W04 base}; do
  cp $H/test_audit_probe.py $B/$t/tests/schema/test_audit_probe.py
  echo "===== $t probes"; bash $H/runt.sh $B/$t schema.test_audit_probe | grep -oE "PROBE.*|Error:|^Ran|^OK|^FAILED"
done
