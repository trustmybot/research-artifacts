#!/bin/bash
# Re-run: bash run_suites.sh  runs schema + migrations suites on gold and cand_P11 (15278 trees)
B=$TMPDIR/audit/b13/15278; H=$(cd "$(dirname "$0")" && pwd)
for t in gold cand_P11; do
  echo "===== $t"; bash $H/runt.sh $B/$t schema migrations | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
done
