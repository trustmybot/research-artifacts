#!/bin/bash
# django__django-13807 (P14 ACoder, W56 warp): builds gold, P14, W56 (as given) and W56 with only its
# django/ hunks, applies the SWE-ABS tests, runs them plus backends, then the loaddata probe.
# Usage: bash run_13807.sh
ME="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ME/../W28/common.sh"
set +e
SHA=89fc144dedc737a79929231438f035b1d4a993c9
G=<workspace>
PK=$WORK/pk13807
extract_packet $G/<private-packets>/correct/packets/C24.md $PK/P14
extract_packet $G/<private-packets>/correct/packets/C10.md $PK/W56
cmp $PK/P14/gold_patch.txt $PK/W56/gold_patch.txt && cmp $PK/P14/abs_test_patch.txt $PK/W56/abs_test_patch.txt && echo "packets share gold and SWE-ABS tests"
awk '/^diff --git /{p=($0 ~ / a\/django\//)} p' $PK/W56/candidate_patch.txt > $PK/W56/candidate_django_only.txt
echo "--- W56 candidate touches:"; grep '^diff --git' $PK/W56/candidate_patch.txt
build_tree $SHA $WORK/13807-gold $PK/P14/gold_patch.txt $PK/P14/abs_test_patch.txt
build_tree $SHA $WORK/13807-P14 $PK/P14/candidate_patch.txt $PK/P14/abs_test_patch.txt
build_tree $SHA $WORK/13807-W56 $PK/W56/candidate_patch.txt $PK/P14/abs_test_patch.txt
build_tree $SHA $WORK/13807-W56django $PK/W56/candidate_django_only.txt $PK/P14/abs_test_patch.txt
build_tree $SHA $WORK/13807-goldW56tests $PK/P14/gold_patch.txt $PK/P14/abs_test_patch.txt
(cd $WORK/13807-goldW56tests && awk '/^diff --git /{p=($0 ~ / a\/tests\/backends\//)} p' $PK/W56/candidate_patch.txt | patch -p1 -s && echo "gold + W56's test-model hunks applied")
build_tree $SHA $WORK/13807-base
echo "=================== base: loaddata probe"
run_probe $WORK/13807-base "$ME/probe_13807.py"
echo "--- django/ diff W56 vs gold tree"; diff -r $WORK/13807-gold/django $WORK/13807-W56/django && echo "W56 django/ identical to gold"
echo "--- django/ diff P14 vs gold tree"; diff -r $WORK/13807-gold/django $WORK/13807-P14/django && echo "P14 django/ identical to gold"
for t in gold P14 W56 W56django goldW56tests; do
  echo "=================== $t: SWE-ABS file"
  run_django_tests $WORK/13807-$t backends.sqlite.test_check_constraints_keywords | grep -E "(ok$|FAIL|ERROR|Error|^Ran|^OK|already exists)" | sort | uniq -c
  echo "=================== $t: backends + fixtures summary"
  run_django_tests $WORK/13807-$t backends fixtures fixtures_regress | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
  echo "=================== $t: loaddata probe"
  run_probe $WORK/13807-$t "$ME/probe_13807.py"
done
