#!/bin/bash
# One-command rerun for django__django-11276 (W13). Needs trees built by build_trees.sh (run: bash build_trees.sh $TMPDIR/audit/b1 after extract_patches.py) under $TMPDIR/audit/b1.
E=<scratch>/audit/evidence
W="$TMPDIR/audit/b1"
for t in 11276-gold 11276-W13 11276-base; do
  bash "$E/W13/run_abs_tests.sh" "$W" "$t" utils_tests.test_html_escape_integration utils_tests.test_html \
    template_tests.filter_tests.test_urlize template_tests.filter_tests.test_escape
done
bash "$E/W13/run_probe.sh" "$W" "$E/W13/probe_11276.py" 11276-gold 11276-W13 11276-base
