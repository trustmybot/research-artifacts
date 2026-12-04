#!/bin/bash
# One-command rerun for django__django-11265 (P28, W31). Needs trees built by build_trees.sh (run: bash build_trees.sh $TMPDIR/audit/b1 after extract_patches.py) under $TMPDIR/audit/b1.
E=<scratch>/audit/evidence
W="$TMPDIR/audit/b1"
for t in 11265-gold 11265-P28 11265-W31 11265-base; do bash "$E/P28/run_abs_tests.sh" "$W" "$t" filtered_relation; done
bash "$E/P28/run_probe.sh" "$W" "$E/P28/probe_11265_m2m.py" 11265-gold 11265-P28 11265-W31
bash "$E/P28/run_probe.sh" "$W" "$E/P28/probe_11265.py" 11265-gold 11265-P28 11265-W31 11265-base
bash "$E/P28/run_probe.sh" "$W" "$E/P28/probe_11265_b.py" 11265-gold 11265-P28 11265-W31
