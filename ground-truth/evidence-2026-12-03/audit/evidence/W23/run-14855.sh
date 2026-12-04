#!/bin/bash
# Usage: bash run-14855.sh   (re-builds gold and W23 trees of django__django-14855 and runs tests + probe)
source "$(dirname "$0")/common.sh"
SHA=475cffd1d64c690cdad16ede4d5e81985738ceb4
PK=$WORK/pk
T=$WORK/t14855
extract_packet <private-packets>/correct/packets/C05.md $PK/W23

build_tree $SHA $T/gold $PK/W23/gold_patch.txt $PK/W23/abs_test_patch.txt
build_tree $SHA $T/W23 $PK/W23/candidate_patch.txt $PK/W23/abs_test_patch.txt
for tree in gold W23; do
  cp "$HERE/b11_probe_urls.py" "$HERE/test_b11_probe.py" $T/$tree/tests/admin_views/
done

for tree in gold W23; do
  echo "===== SWE-ABS readonly FK link tests + admin_views.tests.ReadonlyTest on $tree"
  run_django_tests $T/$tree admin_views.tests.ReadonlyTest | grep -E "(FAIL|ERROR|foreignkey_links)|^Ran|^OK|^FAILED|Error:|^    " | sed 's/^/  /'
done
for tree in gold W23; do
  echo "===== admin_views (full app) on $tree"
  run_django_tests $T/$tree admin_views | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" | sed 's/^/  /'
done
for tree in gold W23; do
  echo "===== probe on $tree"
  run_django_tests $T/$tree admin_views.test_b11_probe | grep -E "^PROBE|^Ran|^OK|^FAILED|Error" | sed 's/^/  /'
done
