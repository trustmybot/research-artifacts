#!/bin/bash
# One-command rerun for django__django-11239 (W46, P15). Needs trees built by build_trees.sh (run: bash build_trees.sh $TMPDIR/audit/b1 after extract_patches.py)
# under $TMPDIR/audit/b1 and psql (postgresql@18) on PATH.
E=<scratch>/audit/evidence
W="$TMPDIR/audit/b1"
export PATH=/opt/homebrew/opt/postgresql@18/bin:$PATH
for t in 11239-gold 11239-P15 11239-W46 11239-base; do bash "$E/W46/run_abs_tests.sh" "$W" "$t" dbshell; done
bash "$E/W46/run_probe.sh" "$W" "$E/W46/probe_11239.py" 11239-gold 11239-W46 11239-P15 11239-base
