#!/bin/bash
# Re-run: builds trees if missing, runs expressions + migrations.test_writer on gold and W20, then the deconstruct/serialize probe on base/gold/W20
A=<scratch>/audit
bash $A/evidence/b12/build_trees.sh >/dev/null
for t in 15161-gold 15161-W20; do
  bash $A/evidence/b12/run_tests.sh $t expressions migrations.test_writer 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED|^ValueError" | sed "s/^/$t: /"
done
bash $A/evidence/b12/run_probe.sh $A/evidence/W20/probe_15161.py 15161-base 15161-gold 15161-W20
