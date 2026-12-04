#!/bin/bash
# Re-run: bash run_abs.sh   (trees from build: $TMPDIR/audit/b13/15278/{gold,cand_P11,cand_W04}, each with the SWE-ABS test patch)
B=$TMPDIR/audit/b13/15278; H=$(cd "$(dirname "$0")" && pwd)
for t in gold cand_P11 cand_W04; do
  echo "===== $t"; bash $H/runt.sh $B/$t schema.test_sqlite_add_unique_o2o | grep -E "^test_|Error:|^Ran|^OK|^FAILED"
done
