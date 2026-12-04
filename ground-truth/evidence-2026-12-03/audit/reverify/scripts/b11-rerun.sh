#!/bin/bash
# Run-only variant of evidence/<sheet>/run-<id>.sh: same test and probe commands on the existing trees, no extract/rebuild.
# Usage: bash b11-rerun.sh 14376|14771|14787|14855
E=<scratch>/audit/evidence
AUDIT=<scratch>/audit
WORK=<tmp>/audit/b11
PY=$AUDIT/cache/venv/py3.8/bin/python
run_django_tests() {
  local tree=$1; shift
  (cd "$tree/tests" && PYTHONPATH="$tree" "$PY" -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1) || true
}
run_probe() {
  local tree=$1 script=$2; shift 2
  (cd "$tree/tests" && PYTHONPATH="$tree:$tree/tests" "$PY" "$script" "$@" 2>&1) || true
}
case "$1" in
14376)
  T=$WORK/t14376; HERE=$E/P20
  for tree in gold P20 W12; do
    echo "===== SWE-ABS dbshell.test_mysql on $tree"
    run_django_tests $T/$tree dbshell.test_mysql | grep -E "\.\.\. |^Ran|^OK|^FAILED|Error|assert" | sed 's/^/  /'
  done
  for tree in gold P20 W12; do
    echo "===== probe on $tree"
    run_probe $T/$tree "$HERE/probe_14376.py"
  done ;;
14771)
  T=$WORK/t14771; HERE=$E/P26
  for tree in gold P26 W38; do
    echo "===== SWE-ABS utils_tests.test_autoreload_xoptions + utils_tests.test_autoreload on $tree"
    run_django_tests $T/$tree utils_tests.test_autoreload_xoptions utils_tests.test_autoreload | grep -E "(FAIL|ERROR|xoptions)|^Ran|^OK|^FAILED|Error:" | sed 's/^/  /'
  done
  for tree in gold P26 W38; do
    echo "===== probe on $tree (python -X utf8 -X foo=bar -W ignore::DeprecationWarning)"
    (cd $WORK && PYTHONPATH=$T/$tree "$PY" -X utf8 -X foo=bar -W ignore::DeprecationWarning "$HERE/probe_14771.py" 2>&1) || true
  done ;;
14787)
  T=$WORK/t14787; HERE=$E/W22
  for tree in gold W22; do
    echo "===== SWE-ABS decorators.test_method_decorator_wrapper_assignments + decorators on $tree"
    run_django_tests $T/$tree decorators | grep -E "(FAIL|ERROR|wrapper_assignments)|^Ran|^OK|^FAILED|Error:" | sed 's/^/  /'
  done
  for tree in gold W22; do
    echo "===== probe on $tree"
    (cd $WORK && PYTHONPATH=$T/$tree "$PY" "$HERE/probe_14787.py" 2>&1) || true
  done ;;
14855)
  T=$WORK/t14855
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
  done ;;
esac
