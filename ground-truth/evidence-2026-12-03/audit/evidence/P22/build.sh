#!/bin/bash
# Builds django__django-13112 trees for P22 and W49: gold, P22 candidate, W49 candidate, base; each with the SWE-ABS test patch.
source "$(dirname "$0")/common.sh"
SHA=09914ccf688974e068941f55412b930729bafa06
extract_packet <private-packets>/correct/packets/C23.md "$WORK/pk/P22"
extract_packet <private-packets>/findings/gold/django__django-13112.20250915_JoyCode.json "$WORK/pk/W49"
cmp "$WORK/pk/P22/gold_patch.txt" "$WORK/pk/W49/gold_patch.txt" && echo "gold patches identical"
cmp "$WORK/pk/P22/abs_test_patch.txt" "$WORK/pk/W49/abs_test_patch.txt" && echo "abs test patches identical"
build_tree $SHA "$WORK/13112-gold" "$WORK/pk/W49/gold_patch.txt" "$WORK/pk/W49/abs_test_patch.txt"
build_tree $SHA "$WORK/13112-P22" "$WORK/pk/P22/candidate_patch.txt" "$WORK/pk/W49/abs_test_patch.txt"
build_tree $SHA "$WORK/13112-W49" "$WORK/pk/W49/candidate_patch.txt" "$WORK/pk/W49/abs_test_patch.txt"
build_tree $SHA "$WORK/13112-base" "$WORK/pk/W49/abs_test_patch.txt"
