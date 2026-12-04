#!/bin/bash
# Builds django__django-13315 trees for W45: gold, candidate, base; each with the SWE-ABS test patch.
source "$(dirname "$0")/common.sh"
SHA=36bc47069ce071e80c8129500de3b8664d2058a7
PK="$WORK/pk/W45"
extract_packet <private-packets>/findings/gold/django__django-13315.20250929_Prometheus_v1.2_gpt5.json "$PK"
build_tree $SHA "$WORK/13315-gold" "$PK/gold_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13315-W45" "$PK/candidate_patch.txt" "$PK/abs_test_patch.txt"
build_tree $SHA "$WORK/13315-base" "$PK/abs_test_patch.txt"
