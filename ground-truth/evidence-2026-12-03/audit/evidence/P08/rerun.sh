#!/bin/bash
# Re-run: builds trees if missing, runs the SWE-ABS optimizer tests and a 3000-sequence optimizer sweep on gold and P08, then compares outputs
A=<scratch>/audit
bash $A/evidence/b12/build_trees.sh >/dev/null
for t in 15268-gold 15268-P08; do
  bash $A/evidence/b12/run_tests.sh $t migrations.test_alter_together_optimizer 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed "s/^/$t: /"
  bash $A/evidence/b12/run_probe.sh $A/evidence/P08/probe_15268.py $t | tail -n +2 > "$TMPDIR/audit/b12/sweep-$t.log"
done
head -6 "$TMPDIR/audit/b12/sweep-15268-P08.log"
cmp "$TMPDIR/audit/b12/sweep-15268-gold.log" "$TMPDIR/audit/b12/sweep-15268-P08.log" && echo "gold and P08 optimizer outputs identical on all sequences"
