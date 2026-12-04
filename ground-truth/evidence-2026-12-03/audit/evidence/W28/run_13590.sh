#!/bin/bash
# Builds django__django-13590 trees (gold, W28 candidate, P25 candidate), runs the SWE-ABS test file,
# the related existing suites, and the public-API probe. Usage: bash run_13590.sh
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/common.sh"
set +e
SHA=755dbf39fcdc491fe9b588358303e259c7750be4
G=<workspace>
PK=$WORK/pk13590
extract_packet $G/<private-packets>/findings/gold/django__django-13590.20250515_Refact_Agent.json $PK/W28
extract_packet $G/<private-packets>/correct/packets/C18.md $PK/P25
cmp $PK/W28/gold_patch.txt $PK/P25/gold_patch.txt && cmp $PK/W28/abs_test_patch.txt $PK/P25/abs_test_patch.txt && echo "packets share gold and SWE-ABS tests"
build_tree $SHA $WORK/13590-gold $PK/W28/gold_patch.txt $PK/W28/abs_test_patch.txt
build_tree $SHA $WORK/13590-W28 $PK/W28/candidate_patch.txt $PK/W28/abs_test_patch.txt
build_tree $SHA $WORK/13590-P25 $PK/P25/candidate_patch.txt $PK/W28/abs_test_patch.txt
build_tree $SHA $WORK/13590-base $PK/W28/abs_test_patch.txt
for t in gold W28 P25 base; do
  echo "=================== $t: SWE-ABS + existing suites"
  run_django_tests $WORK/13590-$t expressions.test_namedtuple_lookups expressions lookup queries 2>&1 | grep -E "(FAIL|ERROR|Error|^Ran|^OK|FAILED|AssertionError)" | grep -v "^test_.* ok$"
done
for t in gold W28 P25 base; do
  echo "=================== $t: probe"
  run_probe $WORK/13590-$t "$HERE/probe_13590.py"
done
