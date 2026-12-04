#!/bin/bash
# Extract packets and build gold / candidate trees (each with the SWE-ABS test patch) for all batch-15 sheets.
source "$(dirname "$0")/common.sh"
P=<private-packets>/findings/gold
build_one() {
  local sheet=$1 inst=$2 agent=$3 sha=$4
  local pk=$WORK/$sheet/packet
  extract_packet "$P/$inst.$agent.json" "$pk"
  build_tree "$sha" "$WORK/$sheet/gold" "$pk/gold_patch.txt" "$pk/abs_test_patch.txt"
  build_tree "$sha" "$WORK/$sheet/cand" "$pk/candidate_patch.txt" "$pk/abs_test_patch.txt"
  build_tree "$sha" "$WORK/$sheet/base"
}
for row in \
  "W52 django__django-15916 20250720_Lingxi-v1.5_claude-4-sonnet-20250514 88e67a54b7ed0210c11523a337b498aadb2f5187" \
  "W60 django__django-15930 20251015_Prometheus_v1.2.1_gpt5 63884829acd207404f2a5c3cc1d6b4cd0a822b70" \
  "W51 django__django-16032 20250623_warp 0c3981eb5094419fe200eb46c71b5376a2266166" \
  "W40 django__django-16527 20250915_JoyCode bd366ca2aeffa869b7dbc0b0aa01caea75e6dc31" \
  "W06 django__django-16560 20250928_trae_doubao_seed_code 51c9bb7cd16081133af4f0ab6d06572660309730" \
  "W19 django__django-16819 20250519_trae 0b0998dc151feb77068e2387c34cc50ef6b356ae"; do
  build_one $row || echo "FAILED $row"
done
