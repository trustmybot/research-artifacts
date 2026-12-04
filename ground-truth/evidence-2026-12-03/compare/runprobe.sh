#!/bin/bash
# usage: runprobe.sh <pyver> <probe.py> <log> <label=tree> ...
PYV=$1; PROBE=$2; LOG=$3; shift 3
PY=<scratch>/audit/cache/venv/$PYV/bin/python
export TMPDIR=<tmp>
: > "$LOG"
for lt in "$@"; do
  label=${lt%%=*}; tree=${lt#*=}
  echo "== $label ($tree)" >> "$LOG"
  (cd "$(dirname "$PROBE")" && PYTHONPATH="$tree:$(dirname "$PROBE")" "$PY" -W ignore "$PROBE" >> "$LOG" 2>&1)
done
cat "$LOG"
