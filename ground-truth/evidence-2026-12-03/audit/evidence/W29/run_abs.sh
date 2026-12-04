#!/bin/bash
# Runs the 13809 SWE-ABS tests (plus the existing runserver tests in admin_scripts.tests.ManageRunserver) on base, gold, P23 and W29 trees.
E=<scratch>/audit/evidence
for T in 13809-base 13809-gold 13809-P23 13809-W29; do
  bash "$E/b9/run_tests.sh" "$T" admin_scripts.test_runserver_skip_checks_ext admin_scripts.tests.ManageRunserver admin_scripts.tests.ManageTestserver 2>&1 | grep -E "^###|\.\.\. |^Ran|^OK|^FAILED|Error:"
done
