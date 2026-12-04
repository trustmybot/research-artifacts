#!/bin/bash
# Runs the SWE-ABS test module and related suites on gold and candidate trees for P07.
R=<scratch>/audit/evidence/b5/run_tests.sh
for t in P07-gold P07-candidate; do
  bash $R <tmp>/audit/b5/trees/$t queries.test_filterable_rhs queries expressions_window expressions
done
