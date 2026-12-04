#!/bin/bash
# Runs the 13837 SWE-ABS tests and the existing utils_tests.test_autoreload suite on base, gold and W53 trees.
E=<scratch>/audit/evidence
for T in 13837-base 13837-gold 13837-W53; do
  bash "$E/b9/run_tests.sh" "$T" utils_tests.test_autoreload_spec utils_tests.test_autoreload 2>&1 | grep -E "^###|\.\.\. (FAIL|ERROR)|^Ran|^OK|^FAILED|Error:|^(FAIL|ERROR):"
done
