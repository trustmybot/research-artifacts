#!/bin/bash
# Runs the 13964 SWE-ABS tests plus the existing many_to_one, one_to_one and many_to_one_null suites on base, gold and W59 trees.
E=<scratch>/audit/evidence
for T in 13964-base 13964-gold 13964-W59; do
  bash "$E/b9/run_tests.sh" "$T" many_to_one one_to_one many_to_one_null 2>&1 | grep -E "^###|test_non_numeric_pk_assignment|\.\.\. (FAIL|ERROR)|^Ran|^OK|^FAILED|^(FAIL|ERROR):|Error: "
done
