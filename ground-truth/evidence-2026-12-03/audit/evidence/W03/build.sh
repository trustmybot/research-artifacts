#!/bin/bash
# Builds django__django-13158 trees for P09 and W03 at the dossier base_commit: gold, P09, W03, base; each with the SWE-ABS test patch of its own packet.
source "$(dirname "$0")/common.sh"
SHA=${SHA:-7af8f4127397279d19ef7c7899e93018274e2f9b}
P=${PFX:-13158}
extract_packet <private-packets>/correct/packets/C02.md "$WORK/pk/P09"
extract_packet <private-packets>/correct/packets/C09.md "$WORK/pk/W03"
cmp "$WORK/pk/P09/gold_patch.txt" "$WORK/pk/W03/gold_patch.txt" && echo "gold patches identical"
cmp "$WORK/pk/P09/abs_test_patch.txt" "$WORK/pk/W03/abs_test_patch.txt" && echo "abs test patches identical"
build_tree $SHA "$WORK/$P-gold" "$WORK/pk/W03/gold_patch.txt" "$WORK/pk/W03/abs_test_patch.txt"
build_tree $SHA "$WORK/$P-P09" "$WORK/pk/P09/candidate_patch.txt" "$WORK/pk/P09/abs_test_patch.txt"
build_tree $SHA "$WORK/$P-W03" "$WORK/pk/W03/candidate_patch.txt" "$WORK/pk/W03/abs_test_patch.txt"
build_tree $SHA "$WORK/$P-base" "$WORK/pk/W03/abs_test_patch.txt"
