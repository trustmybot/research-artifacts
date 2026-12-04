#!/bin/bash
# Re-run: builds trees if missing, runs the SWE-ABS queries tests and the public-API combine probe on base/gold/W08, and diffs gold vs W08 probe output
A=<scratch>/audit
bash $A/evidence/b12/build_trees.sh >/dev/null
for t in 15128-gold 15128-W08; do
  bash $A/evidence/b12/run_tests.sh $t queries 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed "s/^/$t: /"
done
for t in 15128-base 15128-gold 15128-W08; do
  bash $A/evidence/b12/run_probe.sh $A/evidence/W08/probe_15128.py $t > "$TMPDIR/audit/b12/probe-$t.log" 2>&1
done
echo "--- gold vs W08 probe diff (lines that differ)"
diff "$TMPDIR/audit/b12/probe-15128-gold.log" "$TMPDIR/audit/b12/probe-15128-W08.log"
echo "--- base AssertionError count (issue reproduced on base)"
grep -c AssertionError "$TMPDIR/audit/b12/probe-15128-base.log"
