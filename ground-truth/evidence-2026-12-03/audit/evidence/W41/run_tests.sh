#!/bin/bash
# Re-run: bash run_tests.sh  (trees $TMPDIR/audit/b13/15280/{gold,cand_P24,cand_W41,base}, each with the W41 packet's SWE-ABS test patch)
B=$TMPDIR/audit/b13/15280; H=$(cd "$(dirname "$0")" && pwd)
for t in ${TREES:-gold cand_P24 cand_W41 base}; do
  echo "===== $t SWE-ABS prefetch_related"; bash $H/runt.sh $B/$t prefetch_related | grep -E "^(FAIL|ERROR):|Error:|^Ran|^OK|^FAILED"
  echo "===== $t related suites"; bash $H/runt.sh $B/$t many_to_one one_to_one foreign_object known_related_objects defer select_related_onetoone custom_managers multiple_database | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
done
