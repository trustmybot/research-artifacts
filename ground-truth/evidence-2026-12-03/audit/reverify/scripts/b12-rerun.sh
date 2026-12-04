#!/bin/bash
# Run-only variant of evidence/<sheet>/rerun.sh: skips build_trees.sh (trees exist) and writes probe outputs to stdout / reverify.
# Usage: TMPDIR=<tmp> bash b12-rerun.sh 14999|15128|15161|15268
A=<scratch>/audit
R=$A/reverify
case "$1" in
14999)
  for t in 14999-gold 14999-P03 14999-W02 14999-base; do bash $A/evidence/b12/run_tests.sh $t migrations.test_rename_model_noop_extra 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED|Error" | sed "s/^/$t: /"; done
  for t in 14999-gold 14999-P03 14999-W02; do bash $A/evidence/b12/run_tests.sh $t migrations.test_operations 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed "s/^/$t ops: /"; done
  bash $A/evidence/b12/run_probe.sh $A/evidence/W02/probe_14999.py 14999-base 14999-gold 14999-P03 14999-W02 ;;
15128)
  for t in 15128-gold 15128-W08; do
    bash $A/evidence/b12/run_tests.sh $t queries 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED|Error" | sed "s/^/$t: /"
  done
  for t in 15128-base 15128-gold 15128-W08; do
    bash $A/evidence/b12/run_probe.sh $A/evidence/W08/probe_15128.py $t > "$R/W08/probe-$t.log" 2>&1
  done
  echo "--- gold vs W08 probe diff (lines that differ)"
  diff "$R/W08/probe-15128-gold.log" "$R/W08/probe-15128-W08.log"
  echo "--- base AssertionError count (issue reproduced on base)"
  grep -c AssertionError "$R/W08/probe-15128-base.log" ;;
15161)
  for t in 15161-gold 15161-W20; do
    bash $A/evidence/b12/run_tests.sh $t expressions migrations.test_writer 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED|^ValueError" | sed "s/^/$t: /"
  done
  bash $A/evidence/b12/run_probe.sh $A/evidence/W20/probe_15161.py 15161-base 15161-gold 15161-W20 ;;
15268)
  for t in 15268-gold 15268-P08; do
    bash $A/evidence/b12/run_tests.sh $t migrations.test_alter_together_optimizer 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed "s/^/$t: /"
    bash $A/evidence/b12/run_probe.sh $A/evidence/P08/probe_15268.py $t | tail -n +2 > "$R/P08/sweep-$t.log"
  done
  head -6 "$R/P08/sweep-15268-P08.log"
  cmp "$R/P08/sweep-15268-gold.log" "$R/P08/sweep-15268-P08.log" && echo "gold and P08 optimizer outputs identical on all sequences" ;;
esac
