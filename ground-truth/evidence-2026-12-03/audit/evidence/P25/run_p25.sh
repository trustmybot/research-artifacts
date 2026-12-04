#!/bin/bash
# P25 (django__django-13590 / trae): reuses the trees built by evidence/W28/run_13590.sh (run that first),
# then runs the shared probe and the type probe on gold and candidate. Usage: bash run_p25.sh
ME="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ME/../W28/common.sh"
HERE=$ME
set +e
[ -d $WORK/13590-P25 ] || bash "$HERE/../W28/run_13590.sh" >/dev/null
for t in gold P25; do
  echo "=================== $t: SWE-ABS file"
  run_django_tests $WORK/13590-$t expressions.test_namedtuple_lookups | grep -E "(ok$|FAIL|ERROR|^Ran|^OK)"
  echo "=================== $t: shared probe"
  run_probe $WORK/13590-$t "$HERE/../W28/probe_13590.py"
  echo "=================== $t: type probe"
  run_probe $WORK/13590-$t "$HERE/probe_13590_types.py"
done
