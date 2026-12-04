#!/bin/bash
# Re-runs the saved b16 evidence scripts (rt.sh / run_probe.sh) unchanged, plus the W24 py3.7 run from verify/W24.sh; logs go to reverify/<sheet>/.
A=<scratch>/audit
E=$A/evidence
R=$A/reverify
export TMPDIR=<tmp>
export PYTHONDONTWRITEBYTECODE=1
mkdir -p $R/P05 $R/W43 $R/W11 $R/W17 $R/W24
bash $E/P05/rt.sh P05 py3.10 serializers.test_m2m_select_related_manager > $R/P05/abs_tests.log 2>&1
bash $E/P05/run_probe.sh P05 py3.10 probe_16938.py > $R/P05/probe_16938.log 2>&1
bash $E/W43/rt.sh W43 py3.10 serializers.test_m2m_select_related_manager > $R/W43/abs_tests.log 2>&1
bash $E/W43/run_probe.sh W43 py3.10 probe_16938_w43.py > $R/W43/probe_16938_w43.log 2>&1
bash $E/W11/rt.sh W11 py3.10 model_formsets.test_uuid > $R/W11/abs_tests.log 2>&1
bash $E/W11/run_probe.sh W11 py3.10 probe_16950.py > $R/W11/probe_16950.log 2>&1
bash $E/W11/run_probe.sh W11 py3.10 probe_16950_autopk.py > $R/W11/probe_16950_autopk.log 2>&1
bash $E/W17/rt.sh W17 py3.10 migrations.test_nested_class_methods migrations.test_writer > $R/W17/abs_tests.log 2>&1
bash $E/W17/run_probe.sh W17 py3.10 probe_17087.py > $R/W17/probe_17087.log 2>&1
bash $A/verify/W24.sh > $R/W24/W24.log 2>&1
echo b16 done
