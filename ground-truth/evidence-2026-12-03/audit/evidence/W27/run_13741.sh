#!/bin/bash
# W27 (django__django-13741 / Prometheus): builds gold and candidate trees with the SWE-ABS tests,
# runs the SWE-ABS file and auth_tests, then the public-API probe. Usage: bash run_13741.sh
ME="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ME/../W28/common.sh"
HERE=$ME
set +e
SHA=d746f28949c009251a8741ba03d156964050717f
PK=$WORK/pk13741
extract_packet <private-packets>/findings/gold/django__django-13741.20250929_Prometheus_v1.2_gpt5.json $PK
build_tree $SHA $WORK/13741-gold $PK/gold_patch.txt $PK/abs_test_patch.txt
build_tree $SHA $WORK/13741-W27 $PK/candidate_patch.txt $PK/abs_test_patch.txt
for t in gold W27; do
  echo "=================== $t: SWE-ABS file"
  run_django_tests $WORK/13741-$t auth_tests.test_readonly_password_disabled | grep -E "(ok$|FAIL|ERROR|Error|^Ran|^OK)"
  echo "=================== $t: auth_tests + admin_views summary"
  run_django_tests $WORK/13741-$t auth_tests | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
  echo "=================== $t: probe"
  run_probe $WORK/13741-$t "$HERE/probe_13741.py"
done
