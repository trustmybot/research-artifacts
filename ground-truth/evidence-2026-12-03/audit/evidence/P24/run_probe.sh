#!/bin/bash
# Re-run: bash run_probe.sh  (trees $TMPDIR/audit/b13/15280/{gold,cand_P24,cand_W41,base} from setup_tree.sh + SWE-ABS test patch)
B=$TMPDIR/audit/b13/15280; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_P24 cand_W41 base}; do
  cp $H/test_audit_probe.py $B/$t/tests/prefetch_related/test_audit_probe.py
  echo "===== $t probes"; bash $H/runt.sh $B/$t prefetch_related.test_audit_probe | grep -oE "PROBE.*|Error:.*|^Ran.*|^OK|^FAILED.*" | sort
done
