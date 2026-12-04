#!/bin/bash
# Runs the SWE-ABS test module and the migrations suite on gold and candidate trees for W07.
R=<scratch>/audit/evidence/b5/run_tests.sh
for t in W07-gold W07-candidate; do
  bash $R <tmp>/audit/b5/trees/$t migrations.test_mti_field_removal migrations
done
