#!/bin/bash
# Same steps as evidence/<sheet>/run.sh, minus build.sh (trees already exist; not rebuilt).
# Usage: b6_norebuild.sh <instance> <probe.py> <abs_label> "<trees for abs>" "<suite labels>" "<trees for suites>" "<trees for probe>"
E=<scratch>/audit/evidence
export TMPDIR=<tmp>
source $E/W49/common.sh
set +e
I=$1; P=$2; ABS=$3
for t in $4; do echo; echo "################ SWE-ABS $ABS on $t"; run_django_tests "$WORK/$I-$t" $ABS | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:'; done
for t in $6; do echo; echo "################ existing suites $5 on $t"; run_django_tests "$WORK/$I-$t" $5 | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'; done
for t in $7; do echo; echo "################ $(basename $P) on $t"; run_probe "$WORK/$I-$t" "$P"; done
