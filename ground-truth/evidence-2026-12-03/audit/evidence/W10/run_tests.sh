#!/bin/bash
# Re-run: bash run_tests.sh  (trees $TMPDIR/audit/b13/15315/{gold,cand_P16,cand_W10,base}, each with the SWE-ABS test patch)
B=$TMPDIR/audit/b13/15315; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_P16 cand_W10 base}; do
  echo "===== $t SWE-ABS"; bash $H/runt.sh $B/$t model_fields.test_field_hash_immutability | grep -E "^test_|Error:|^Ran|^OK|^FAILED"
  echo "===== $t suites"; bash $H/runt.sh $B/$t model_fields model_inheritance model_inheritance_regress model_meta migrations model_forms field_deconstruction | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
done
