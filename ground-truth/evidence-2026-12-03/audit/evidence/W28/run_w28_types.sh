#!/bin/bash
# Runs the P25 type probe on the W28 tree (built by run_13590.sh). Usage: bash run_w28_types.sh
ME="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ME/common.sh"
set +e
for t in gold W28; do echo "=== $t"; run_probe $WORK/13590-$t "$ME/../P25/probe_13590_types.py"; done
