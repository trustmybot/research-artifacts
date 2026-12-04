#!/bin/bash
# Re-run: bash run_probe.sh  (trees $TMPDIR/audit/b13/15315/{gold,cand_P16,cand_W10,base})
B=$TMPDIR/audit/b13/15315; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_P16 cand_W10 base}; do
  cp $H/test_audit_probe.py $B/$t/tests/model_fields/test_audit_probe.py
  echo "===== $t probes"; bash $H/runt.sh $B/$t model_fields.test_audit_probe | grep -oE "PROBE.*|Error:.*|^Ran.*|^OK|^FAILED.*"
done
