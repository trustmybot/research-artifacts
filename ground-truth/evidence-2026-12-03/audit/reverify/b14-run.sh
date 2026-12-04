#!/bin/bash
# Re-runs b14 SWE-ABS test sets and probes; probe test files are already present in the trees (checked identical), so no copy step.
A=<scratch>/audit
R=$A/reverify
RT=$A/evidence/b14/run-tests.sh
export TMPDIR=<tmp>
labels() {
  case $1 in
    W01) echo "proxy_models defer defer_regress select_related";;
    W21) echo "model_inheritance_regress model_inheritance update";;
    W25) echo "template_tests.filter_tests.test_floatformat_decimal_precision_extended template_tests.filter_tests.test_floatformat";;
    W30) echo "filtered_relation";;
    W32) echo "template_tests.test_autoreloader";;
    W47) echo "admin_widgets.test_empty_label_overrides";;
  esac
}
for s in W01 W21 W25 W30 W32 W47; do
  mkdir -p $R/$s
  for k in base gold cand; do
    [ -d $TMPDIR/audit/b14/trees/$s-$k ] || { echo "missing tree $s-$k" > $R/$s/tests-$k.log; continue; }
    bash $RT $s $k $(labels $s) > $R/$s/tests-$k.log 2>&1
  done
done
for k in gold cand; do bash $RT W47 $k admin_widgets.test_b14_probe 2>&1 | grep -E "###|PROBE|OK|FAIL|Error"; done > $R/W47/probe.log
for k in base gold cand; do bash $RT W21 $k model_inheritance_regress.test_b14_probe model_inheritance 2>&1 | grep -E "###|PROBE|^OK|^FAILED|Error"; done > $R/W21/probe.log
for k in base gold cand; do bash $RT W30 $k filtered_relation.test_b14_probe 2>&1 | grep -E "###|PROBE|^OK|^FAILED|Error"; done > $R/W30/probe.log
PY="$A/cache/venv/py3.8/bin/python"
for k in base gold cand; do echo "### $k"; PYTHONPATH="$TMPDIR/audit/b14/trees/W25-$k" "$PY" "$A/evidence/W25/probe.py" 2>&1; done > $R/W25/probe.log
for case in none_dir whitespace_dir; do for k in base gold cand; do echo "### $k $case"; PYTHONPATH="$TMPDIR/audit/b14/trees/W32-$k" "$PY" "$A/evidence/W32/probe.py" $case 2>&1; done; done > $R/W32/probe.log
echo b14 done
