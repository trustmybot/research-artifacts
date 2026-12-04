#!/bin/bash
# Runs the SWE-ABS test module and related suites on gold and candidate trees for W36.
R=<scratch>/audit/evidence/b5/run_tests.sh
for t in W36-gold W36-candidate; do
  bash $R <tmp>/audit/b5/trees/$t expressions aggregation aggregation_regress annotations expressions_case
done
