#!/bin/bash
# Runs the SWE-ABS test module and related suites on gold and candidate trees for W33.
R=<scratch>/audit/evidence/b5/run_tests.sh
for t in W33-gold W33-candidate; do
  bash $R <tmp>/audit/b5/trees/$t migrations.test_index_unique_interaction migrations.test_operations schema
done
