#!/bin/bash
# Builds django__django-13297 trees for P19: gold, candidate, base; each with the SWE-ABS test patch.
# The packet's SWE-ABS slot is "none", so the test patch is taken from the cached SWE-ABS dataset row.
source "$(dirname "$0")/common.sh"
SHA=8954f255bbf5f4ee997fd6de62cb50fc9b5dd697
PK="$WORK/pk/P19"
extract_packet <private-packets>/findings/gold/django__django-13297.20251014_Lingxi_kimi_k2.json "$PK"
python3 -I "$HERE/abs_row.py" <private-packets>/findings/cache/swe-abs-rows.json django__django-13297 "$PK/swe_abs_tests.diff"
build_tree $SHA "$WORK/13297-gold" "$PK/gold_patch.txt" "$PK/swe_abs_tests.diff"
build_tree $SHA "$WORK/13297-P19" "$PK/candidate_patch.txt" "$PK/swe_abs_tests.diff"
build_tree $SHA "$WORK/13297-base" "$PK/swe_abs_tests.diff"
