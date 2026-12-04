#!/bin/bash
# Run probe.py (Case/When through the QuerySet API, SQLite) on base, gold and candidate.
source "$(dirname "$0")/../W52/common.sh"
for t in base gold cand; do
  echo "=================== $t"
  run_probe "$WORK/W60/$t" "$(cd "$(dirname "$0")" && pwd)/probe.py"
done
