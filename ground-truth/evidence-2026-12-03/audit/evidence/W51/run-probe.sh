#!/bin/bash
# Run probe.py (__in subqueries with alias()/values() through the QuerySet API, SQLite) on base, gold and candidate.
source "$(dirname "$0")/../W52/common.sh"
for t in base gold cand; do
  echo "=================== $t"
  run_probe "$WORK/W51/$t" "$(cd "$(dirname "$0")" && pwd)/probe.py"
done
