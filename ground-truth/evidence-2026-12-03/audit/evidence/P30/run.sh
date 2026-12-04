#!/bin/bash
# Runs the enum-serializer probe on base, gold and both 11815 candidates (P30, W18).
# Trees: $TMPDIR/audit/b3/trees/11815/{base,gold,P30,W18} built by setup_trees.sh.
HERE=$(cd "$(dirname "$0")" && pwd)
B=${B:-$TMPDIR/audit/b3}
PY=$B/venv38/bin/python
for t in base gold P30 W18; do
  echo "=== tree $t"
  PYTHONPATH=$B/trees/11815/$t "$PY" "$HERE/probe_enum_serializer.py"
done
