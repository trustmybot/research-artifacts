#!/bin/bash
# Re-run: bash run_probe.sh  (trees $TMPDIR/audit/b13/15280/{gold,cand_W41,base})
B=$TMPDIR/audit/b13/15280; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_W41 base}; do
  cp $H/test_audit_probe.py $B/$t/tests/prefetch_related/test_audit_probe_w41.py
  echo "===== $t probes"; bash $H/runt.sh $B/$t prefetch_related.test_audit_probe_w41 | grep -oE "PROBE.*|Error:.*|^Ran.*|^OK|^FAILED.*" | sort
done
