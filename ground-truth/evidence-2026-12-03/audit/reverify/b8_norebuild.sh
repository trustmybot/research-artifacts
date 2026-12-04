#!/bin/bash
# Same test/probe steps as evidence/W28/run_13590.sh, W27/run_13741.sh and P14/run_13807.sh, minus extract/build (trees exist; not rebuilt).
E=<scratch>/audit/evidence
export TMPDIR=<tmp>
source $E/W28/common.sh
set +e
case "$1" in
13590)
for t in gold W28 P25 base; do
  echo "=================== $t: SWE-ABS + existing suites"
  run_django_tests $WORK/13590-$t expressions.test_namedtuple_lookups expressions lookup queries 2>&1 | grep -E "(FAIL|ERROR|Error|^Ran|^OK|FAILED|AssertionError)" | grep -v "^test_.* ok$"
done
for t in gold W28 P25 base; do echo "=================== $t: probe"; run_probe $WORK/13590-$t "$E/W28/probe_13590.py"; done
for t in gold W28; do echo "=== $t types"; run_probe $WORK/13590-$t "$E/P25/probe_13590_types.py"; done
;;
13741)
for t in gold W27; do
  echo "=================== $t: SWE-ABS file"
  run_django_tests $WORK/13741-$t auth_tests.test_readonly_password_disabled | grep -E "(ok$|FAIL|ERROR|Error|^Ran|^OK)"
  echo "=================== $t: auth_tests summary"
  run_django_tests $WORK/13741-$t auth_tests | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
  echo "=================== $t: probe"
  run_probe $WORK/13741-$t "$E/W27/probe_13741.py"
done
;;
13807)
echo "=================== base: loaddata probe"; run_probe $WORK/13807-base "$E/P14/probe_13807.py"
echo "--- django/ diff W56 vs gold tree"; diff -r -x __pycache__ $WORK/13807-gold/django $WORK/13807-W56/django && echo "W56 django/ identical to gold"
echo "--- django/ diff P14 vs gold tree"; diff -r -x __pycache__ $WORK/13807-gold/django $WORK/13807-P14/django && echo "P14 django/ identical to gold"
for t in gold P14 W56 W56django goldW56tests; do
  echo "=================== $t: SWE-ABS file"
  run_django_tests $WORK/13807-$t backends.sqlite.test_check_constraints_keywords | grep -E "(ok$|FAIL|ERROR|Error|^Ran|^OK|already exists)" | sort | uniq -c
  echo "=================== $t: backends + fixtures summary"
  run_django_tests $WORK/13807-$t backends fixtures fixtures_regress | grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED"
  echo "=================== $t: loaddata probe"
  run_probe $WORK/13807-$t "$E/P14/probe_13807.py"
done
;;
esac
