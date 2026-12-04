#!/bin/bash
# One-command rerun for django__django-11206 (P29). Needs trees built by build_trees.sh (run: bash build_trees.sh $TMPDIR/audit/b1 after extract_patches.py) under $TMPDIR/audit/b1.
E=<scratch>/audit/evidence
W="$TMPDIR/audit/b1"
for t in 11206-gold 11206-P29 11206-base; do bash "$E/P29/run_abs_tests.sh" "$W" "$t" utils_tests.test_numberformat utils_tests.test_numberformat_small_decimals; done
bash "$E/P29/run_probe.sh" "$W" "$E/P29/probe_p29.py" 11206-gold 11206-P29 11206-base
