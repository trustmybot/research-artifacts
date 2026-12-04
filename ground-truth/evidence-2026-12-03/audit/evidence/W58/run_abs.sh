#!/bin/bash
# Runs the SWE-ABS test module and related suites on gold and candidate trees for W58.
R=<scratch>/audit/evidence/b5/run_tests.sh
for t in W58-gold W58-candidate; do
  bash $R <tmp>/audit/b5/trees/$t invalid_models_tests ordering lookup
done
