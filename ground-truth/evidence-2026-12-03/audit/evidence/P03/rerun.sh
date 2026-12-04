#!/bin/bash
# Re-run: builds trees if missing, runs the SWE-ABS + operations tests and the RenameModel probe on base/gold/P03/W02
A=<scratch>/audit
bash $A/evidence/b12/build_trees.sh >/dev/null
for t in 14999-gold 14999-P03 14999-W02; do bash $A/evidence/b12/run_tests.sh $t migrations.test_rename_model_noop_extra 2>&1 | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed "s/^/$t: /"; done
bash $A/evidence/b12/run_probe.sh $A/evidence/W02/probe_14999.py 14999-base 14999-gold 14999-P03 14999-W02
