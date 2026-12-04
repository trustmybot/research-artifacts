#!/bin/bash
# Runs the SWE-ABS tests (plus neighbouring suites) for every batch-10 sheet; logs go to evidence/<sheet>/run_abs.log.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
E="$HERE/.."
bash "$HERE/run_abs.sh" P17 utils_tests.test_orderedset_reversed utils_tests.test_datastructures > "$E/P17/run_abs.log" 2>&1 &
bash "$HERE/run_abs.sh" W26 utils_tests.test_orderedset_reversed utils_tests.test_datastructures > "$E/W26/run_abs.log" 2>&1 &
bash "$HERE/run_abs.sh" P27 ordering.test_groupby_meta_ordering ordering aggregation aggregation_regress > "$E/P27/run_abs.log" 2>&1 &
bash "$HERE/run_abs.sh" W50 ordering.test_groupby_meta_ordering ordering aggregation aggregation_regress > "$E/W50/run_abs.log" 2>&1 &
bash "$HERE/run_abs.sh" W09 utils_tests.test_autoreload_module_spec utils_tests.test_autoreload > "$E/W09/run_abs.log" 2>&1 &
bash "$HERE/run_abs.sh" P04 aggregation_regress.test_q_in_groupby_subquery aggregation_regress aggregation lookup queries > "$E/P04/run_abs.log" 2>&1 &
wait
echo done
