#!/bin/bash
# Runs the 14053 SWE-ABS-patched staticfiles_tests.test_storage (and the whole staticfiles_tests app) on base, gold and P13 trees.
E=<scratch>/audit/evidence
for T in 14053-base 14053-gold 14053-P13; do
  bash "$E/b9/run_tests.sh" "$T" staticfiles_tests 2>&1 | grep -E "^###|\.\.\. (FAIL|ERROR)|^Ran|^OK|^FAILED|^(FAIL|ERROR):|Error: "
done
